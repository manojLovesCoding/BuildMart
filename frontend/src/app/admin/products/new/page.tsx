"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ImagePlus,
  Loader2,
  Package,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type PricingType = "FIXED" | "AREA";

type MeasurementUnit =
  | "SQ_FT"
  | "SHEET"
  | "PIECE"
  | "PACKET"
  | "BOX"
  | "KG"
  | "LITRE"
  | "METER";

type Category = {
  id: string;
  name: string;
  slug: string;
};

type CategoriesResponse = {
  success: boolean;
  message: string;
  categories: Category[];
};

type CloudinarySignatureResponse = {
  success: boolean;
  message: string;
  signature: string;
  timestamp: number;
  folder: string;
  cloudName: string;
  apiKey: string;
};

type CloudinaryUploadResponse = {
  secure_url: string;
  public_id: string;
};

type ProductImagePayload = {
  imageUrl: string;
  publicId: string;
  altText: string;
  isPrimary: boolean;
};

type ProductCreateResponse = {
  success: boolean;
  message: string;
  product: {
    id: string;
    name: string;
    sku: string;
    slug: string;
  };
};

type ImageDraft = {
  id: string;
  file: File;
  previewUrl: string;
  altText: string;
  isPrimary: boolean;
  uploaded?: {
    imageUrl: string;
    publicId: string;
  };
};

const MAX_IMAGES = 8;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const measurementUnits: { value: MeasurementUnit; label: string }[] = [
  { value: "SQ_FT", label: "Square Feet (sq. ft.)" },
  { value: "SHEET", label: "Sheet" },
  { value: "PIECE", label: "Piece" },
  { value: "PACKET", label: "Packet" },
  { value: "BOX", label: "Box" },
  { value: "KG", label: "Kilogram (kg)" },
  { value: "LITRE", label: "Litre" },
  { value: "METER", label: "Meter" },
];

const inputClass =
  "w-full rounded-xl border border-stone-300 bg-white px-3.5 py-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100";

const labelClass = "mb-2 block text-sm font-semibold text-stone-700";

export default function CreateAdminProductPage() {
  const router = useRouter();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoryError, setCategoryError] = useState("");

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [brand, setBrand] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");

  const [pricingType, setPricingType] = useState<PricingType>("FIXED");
  const [unit, setUnit] = useState<MeasurementUnit>("PIECE");
  const [price, setPrice] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [thickness, setThickness] = useState("");

  const [openingStock, setOpeningStock] = useState("0");
  const [minStock, setMinStock] = useState("0");

  const [images, setImages] = useState<ImageDraft[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [imageError, setImageError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Keep a synchronous reference to image drafts. This prevents two
  // rapid file selections from exceeding the image limit.
  const imagesRef = useRef<ImageDraft[]>([]);
  const submittingRef = useRef(false);

  const updateImages = useCallback(
    (updater: (current: ImageDraft[]) => ImageDraft[]) => {
      const updated = updater(imagesRef.current);
      imagesRef.current = updated;
      setImages(updated);
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();

    const loadCategories = async () => {
      try {
        const response = await apiRequest<CategoriesResponse>(
          "/admin/products/categories",
          { signal: controller.signal },
        );

        if (!controller.signal.aborted) {
          setCategories(response.categories);
          setCategoryError("");
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setCategoryError(
            err instanceof Error ? err.message : "Unable to load categories.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setCategoriesLoading(false);
        }
      }
    };

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadCategories();
      }
    });

    return () => controller.abort();
  }, []);

  // Release temporary browser object URLs when the page unmounts.
  useEffect(() => {
    return () => {
      for (const image of imagesRef.current) {
        URL.revokeObjectURL(image.previewUrl);
      }

      imagesRef.current = [];
    };
  }, []);

  const handleImageSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);

    // Allow selecting the same file again later.
    event.target.value = "";

    if (files.length === 0 || submittingRef.current) return;

    setImageError("");

    const currentImages = imagesRef.current;
    const remainingSlots = MAX_IMAGES - currentImages.length;

    if (remainingSlots <= 0) {
      setImageError(`You can add a maximum of ${MAX_IMAGES} images.`);
      return;
    }

    const selectedFiles = files.slice(0, remainingSlots);
    const newImages: ImageDraft[] = [];
    const errors: string[] = [];

    for (const file of selectedFiles) {
      if (!file.type.startsWith("image/")) {
        errors.push(`${file.name} is not a valid image file.`);
        continue;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        errors.push(`${file.name} exceeds the 5 MB image size limit.`);
        continue;
      }

      try {
        newImages.push({
          id: crypto.randomUUID(),
          file,
          previewUrl: URL.createObjectURL(file),
          altText: file.name.replace(/\.[^/.]+$/, ""),
          isPrimary: false,
        });
      } catch {
        errors.push(`Unable to preview ${file.name}.`);
      }
    }

    if (newImages.length > 0) {
      updateImages((current) => {
        const combined = [...current, ...newImages];

        if (!combined.some((image) => image.isPrimary)) {
          return combined.map((image, index) => ({
            ...image,
            isPrimary: index === 0,
          }));
        }

        return combined;
      });
    }

    if (files.length > remainingSlots) {
      errors.push(
        `Only ${remainingSlots} more image(s) could be selected. Maximum: ${MAX_IMAGES}.`,
      );
    }

    if (errors.length > 0) {
      setImageError(errors.join(" "));
    }
  };

  const handleRemoveImage = (id: string) => {
    if (submittingRef.current) return;

    const imageToRemove = imagesRef.current.find((image) => image.id === id);

    if (!imageToRemove) return;

    URL.revokeObjectURL(imageToRemove.previewUrl);

    updateImages((current) => {
      const updated = current.filter((image) => image.id !== id);

      if (updated.length > 0 && !updated.some((image) => image.isPrimary)) {
        return updated.map((image, index) => ({
          ...image,
          isPrimary: index === 0,
        }));
      }

      return updated;
    });
  };

  const handleSetPrimaryImage = (id: string) => {
    if (submittingRef.current) return;

    updateImages((current) =>
      current.map((image) => ({
        ...image,
        isPrimary: image.id === id,
      })),
    );
  };

  const handleImageAltChange = (id: string, altText: string) => {
    if (submittingRef.current) return;

    updateImages((current) =>
      current.map((image) => (image.id === id ? { ...image, altText } : image)),
    );
  };

  const uploadImageToCloudinary = async (
    file: File,
  ): Promise<CloudinaryUploadResponse> => {
    const signatureResponse = await apiRequest<CloudinarySignatureResponse>(
      "/cloudinary/signature",
      { method: "POST" },
    );

    const formData = new FormData();

    formData.append("file", file);
    formData.append("api_key", signatureResponse.apiKey);
    formData.append("timestamp", String(signatureResponse.timestamp));
    formData.append("folder", signatureResponse.folder);
    formData.append("signature", signatureResponse.signature);

    const uploadResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${signatureResponse.cloudName}/image/upload`,
      {
        method: "POST",
        body: formData,
      },
    );

    let uploadData: CloudinaryUploadResponse | { error?: { message?: string } };

    try {
      uploadData = await uploadResponse.json();
    } catch {
      throw new Error("Cloudinary returned an invalid response.");
    }

    if (!uploadResponse.ok) {
      const message =
        "error" in uploadData ? uploadData.error?.message : undefined;

      throw new Error(message || "Cloudinary image upload failed.");
    }

    if (
      !("secure_url" in uploadData) ||
      !uploadData.secure_url ||
      !uploadData.public_id
    ) {
      throw new Error("Cloudinary returned an invalid image response.");
    }

    return uploadData;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submittingRef.current) return;

    setError("");
    setSuccessMessage("");
    setImageError("");

    if (!name.trim() || !sku.trim() || !categoryId || !price) {
      setError("Please complete all required product fields.");
      return;
    }

    const parsedPrice = Number(price);
    const parsedCostPrice = costPrice === "" ? undefined : Number(costPrice);
    const parsedThickness = thickness === "" ? undefined : Number(thickness);
    const parsedOpeningStock = Number(openingStock);
    const parsedMinStock = Number(minStock);

    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError("Selling price must be greater than zero.");
      return;
    }

    if (
      parsedCostPrice !== undefined &&
      (!Number.isFinite(parsedCostPrice) || parsedCostPrice < 0)
    ) {
      setError("Cost price must be a valid non-negative number.");
      return;
    }

    if (
      parsedThickness !== undefined &&
      (!Number.isFinite(parsedThickness) || parsedThickness <= 0)
    ) {
      setError("Thickness must be greater than zero.");
      return;
    }

    if (!Number.isFinite(parsedOpeningStock) || parsedOpeningStock < 0) {
      setError("Opening stock must be a non-negative number.");
      return;
    }

    if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
      setError("Minimum stock must be a non-negative number.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const imageSnapshot = imagesRef.current;

      setUploadingImages(true);

      const uploadedImages: ProductImagePayload[] = [];

      // Upload sequentially and preserve successful uploads for retries.
      for (const image of imageSnapshot) {
        let uploaded = image.uploaded;

        if (!uploaded) {
          const result = await uploadImageToCloudinary(image.file);

          uploaded = {
            imageUrl: result.secure_url,
            publicId: result.public_id,
          };

          updateImages((current) =>
            current.map((item) =>
              item.id === image.id ? { ...item, uploaded } : item,
            ),
          );
        }

        uploadedImages.push({
          imageUrl: uploaded.imageUrl,
          publicId: uploaded.publicId,
          altText: image.altText.trim(),
          isPrimary: image.isPrimary,
        });
      }

      setUploadingImages(false);

      const payload: Record<string, unknown> = {
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        categoryId,
        pricingType,
        unit,
        price: parsedPrice,
        openingStock: parsedOpeningStock,
        minStock: parsedMinStock,
        images: uploadedImages,
      };

      if (brand.trim()) {
        payload.brand = brand.trim();
      }

      if (description.trim()) {
        payload.description = description.trim();
      }

      if (parsedCostPrice !== undefined) {
        payload.costPrice = parsedCostPrice;
      }

      if (parsedThickness !== undefined) {
        payload.thickness = parsedThickness;
      }

      const response = await apiRequest<ProductCreateResponse>(
        "/admin/products",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );

      setSuccessMessage(response.message || "Product created successfully.");

      router.push("/admin/products");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create product.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      setUploadingImages(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Heading */}
      <div>
        <Link
          href="/admin/products"
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-orange-600"
        >
          <ArrowLeft size={17} />
          Back to Products
        </Link>

        <div className="mt-4">
          <h2 className="text-2xl font-bold text-stone-900">Add New Product</h2>
          <p className="mt-1 text-sm text-stone-500">
            Add a product to your BuildMart catalogue and record its opening
            stock.
          </p>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >
          {successMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <fieldset disabled={submitting} className="min-w-0 space-y-6">
          {/* Basic information */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <Package size={21} />
              </div>
              <div>
                <h3 className="font-semibold text-stone-900">
                  Basic Information
                </h3>
                <p className="text-xs text-stone-500">
                  Product identity and catalogue details.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label htmlFor="product-name" className={labelClass}>
                  Product Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="product-name"
                  type="text"
                  required
                  maxLength={150}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Premium Plywood"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="product-sku" className={labelClass}>
                  SKU <span className="text-red-500">*</span>
                </label>
                <input
                  id="product-sku"
                  type="text"
                  required
                  maxLength={100}
                  value={sku}
                  onChange={(event) => setSku(event.target.value)}
                  placeholder="e.g. PLY-001"
                  className={inputClass}
                />
                <p className="mt-1.5 text-xs text-stone-400">
                  SKU must be unique.
                </p>
              </div>

              <div>
                <label htmlFor="product-brand" className={labelClass}>
                  Brand
                </label>
                <input
                  id="product-brand"
                  type="text"
                  maxLength={100}
                  value={brand}
                  onChange={(event) => setBrand(event.target.value)}
                  placeholder="Enter brand name"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="product-category" className={labelClass}>
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  id="product-category"
                  required
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  disabled={categoriesLoading || categories.length === 0}
                  className={inputClass}
                >
                  <option value="">
                    {categoriesLoading
                      ? "Loading categories..."
                      : "Select category"}
                  </option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>

                {categoryError && (
                  <p className="mt-2 text-xs text-red-600">{categoryError}</p>
                )}

                {!categoriesLoading &&
                  !categoryError &&
                  categories.length === 0 && (
                    <p className="mt-2 text-xs text-amber-700">
                      No active categories are available. Create or activate a
                      category first.
                    </p>
                  )}
              </div>

              <div className="md:col-span-2">
                <label htmlFor="product-description" className={labelClass}>
                  Description
                </label>
                <textarea
                  id="product-description"
                  rows={4}
                  maxLength={5000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Describe the product, its specifications and features..."
                  className={inputClass}
                />
                <p className="mt-1 text-right text-xs text-stone-400">
                  {description.length}/5000
                </p>
              </div>
            </div>
          </section>

          {/* Pricing */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
            <div className="mb-6">
              <h3 className="font-semibold text-stone-900">
                Pricing and Measurement
              </h3>
              <p className="mt-1 text-xs text-stone-500">
                Configure how this product is priced and measured.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label htmlFor="pricing-type" className={labelClass}>
                  Pricing Type <span className="text-red-500">*</span>
                </label>
                <select
                  id="pricing-type"
                  value={pricingType}
                  onChange={(event) =>
                    setPricingType(event.target.value as PricingType)
                  }
                  className={inputClass}
                >
                  <option value="FIXED">Fixed Price</option>
                  <option value="AREA">Area Based</option>
                </select>
                <p className="mt-1.5 text-xs text-stone-400">
                  {pricingType === "AREA"
                    ? "Price is calculated using the product dimensions."
                    : "Price is fixed per selected measurement unit."}
                </p>
              </div>

              <div>
                <label htmlFor="measurement-unit" className={labelClass}>
                  Measurement Unit <span className="text-red-500">*</span>
                </label>
                <select
                  id="measurement-unit"
                  value={unit}
                  onChange={(event) =>
                    setUnit(event.target.value as MeasurementUnit)
                  }
                  className={inputClass}
                >
                  {measurementUnits.map((measurement) => (
                    <option key={measurement.value} value={measurement.value}>
                      {measurement.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="selling-price" className={labelClass}>
                  Selling Price (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  id="selling-price"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="0.00"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="cost-price" className={labelClass}>
                  Cost Price (₹)
                </label>
                <input
                  id="cost-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={costPrice}
                  onChange={(event) => setCostPrice(event.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="thickness" className={labelClass}>
                  Thickness
                </label>
                <input
                  id="thickness"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={thickness}
                  onChange={(event) => setThickness(event.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                />
                <p className="mt-1.5 text-xs text-stone-400">
                  Leave blank if not applicable.
                </p>
              </div>
            </div>
          </section>

          {/* Inventory */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
            <div className="mb-6">
              <h3 className="font-semibold text-stone-900">
                Inventory and Opening Stock
              </h3>
              <p className="mt-1 text-xs text-stone-500">
                Set the initial available quantity and low-stock threshold.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label htmlFor="opening-stock" className={labelClass}>
                  Opening Stock
                </label>
                <input
                  id="opening-stock"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingStock}
                  onChange={(event) => setOpeningStock(event.target.value)}
                  className={inputClass}
                />
                <p className="mt-1.5 text-xs text-stone-400">
                  Initial quantity available in inventory.
                </p>
              </div>

              <div>
                <label htmlFor="minimum-stock" className={labelClass}>
                  Minimum Stock
                </label>
                <input
                  id="minimum-stock"
                  type="number"
                  min="0"
                  step="0.01"
                  value={minStock}
                  onChange={(event) => setMinStock(event.target.value)}
                  className={inputClass}
                />
                <p className="mt-1.5 text-xs text-stone-400">
                  Stock at or below this value is marked as low stock.
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl bg-orange-50 p-4 text-sm text-orange-800">
              <p className="font-semibold">Opening stock record</p>
              <p className="mt-1 text-xs leading-5">
                When opening stock is greater than zero, BuildMart automatically
                records an ADJUSTMENT_IN stock movement. The inventory quantity
                is created in the same database transaction as the product.
              </p>
            </div>
          </section>

          {/* Images */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
            <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-semibold text-stone-900">Product Images</h3>
                <p className="mt-1 text-xs text-stone-500">
                  Images are uploaded securely to Cloudinary when you create the
                  product.
                </p>
              </div>

              <span className="text-xs font-medium text-stone-500">
                {images.length}/{MAX_IMAGES} images
              </span>
            </div>

            <label
              htmlFor="product-images"
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 px-5 py-9 text-center transition hover:border-orange-400 hover:bg-orange-50 ${
                images.length >= MAX_IMAGES
                  ? "pointer-events-none opacity-50"
                  : ""
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                <ImagePlus size={25} />
              </div>
              <p className="mt-3 text-sm font-semibold text-stone-800">
                Click to select product images
              </p>
              <p className="mt-1 text-xs text-stone-500">
                JPG, PNG, WEBP or other image formats · Maximum 5 MB each
              </p>
              <p className="mt-1 text-xs text-stone-400">
                You can select up to {MAX_IMAGES} images.
              </p>
            </label>

            <input
              id="product-images"
              type="file"
              accept="image/*"
              multiple
              disabled={images.length >= MAX_IMAGES}
              onChange={handleImageSelection}
              className="hidden"
            />

            {imageError && (
              <div
                role="alert"
                className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
              >
                <p>{imageError}</p>
                <button
                  type="button"
                  onClick={() => setImageError("")}
                  aria-label="Dismiss image error"
                >
                  <X size={17} />
                </button>
              </div>
            )}

            {images.length > 0 && (
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {images.map((image) => (
                  <div
                    key={image.id}
                    className={`overflow-hidden rounded-xl border ${
                      image.isPrimary
                        ? "border-orange-400 ring-2 ring-orange-100"
                        : "border-stone-200"
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-stone-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image.previewUrl}
                        alt={image.altText || "Product preview"}
                        className="h-full w-full object-contain"
                      />

                      {image.isPrimary && (
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-orange-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                          <Star size={12} fill="currentColor" />
                          Primary
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemoveImage(image.id)}
                        aria-label="Remove image"
                        className="absolute right-2 top-2 rounded-lg bg-white/95 p-2 text-red-600 shadow transition hover:bg-red-50"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <div className="space-y-3 p-3">
                      <div>
                        <label
                          htmlFor={`alt-${image.id}`}
                          className="mb-1 block text-xs font-semibold text-stone-600"
                        >
                          Image alt text
                        </label>
                        <input
                          id={`alt-${image.id}`}
                          type="text"
                          maxLength={250}
                          value={image.altText}
                          onChange={(event) =>
                            handleImageAltChange(image.id, event.target.value)
                          }
                          placeholder="Describe this image"
                          className="w-full rounded-lg border border-stone-200 px-2.5 py-2 text-xs outline-none focus:border-orange-500"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryImage(image.id)}
                          disabled={image.isPrimary}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 transition hover:text-orange-700 disabled:cursor-default disabled:text-stone-400"
                        >
                          <Star
                            size={14}
                            fill={image.isPrimary ? "currentColor" : "none"}
                          />
                          {image.isPrimary ? "Primary image" : "Set as primary"}
                        </button>

                        <span className="text-[10px] text-stone-400">
                          {image.uploaded ? "Uploaded" : "Ready to upload"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 rounded-xl bg-stone-50 p-4 text-xs leading-5 text-stone-500">
              <p className="font-semibold text-stone-700">
                Image upload information
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>
                  Images are uploaded directly to your Cloudinary account.
                </li>
                <li>One image must be selected as the primary image.</li>
                <li>
                  Uploaded images are verified by the backend before the product
                  is saved.
                </li>
                <li>
                  Removing an image from this form does not delete it from
                  Cloudinary.
                </li>
              </ul>
            </div>
          </section>
        </fieldset>

        {/* Submit */}
        <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
          <Link
            href="/admin/products"
            aria-disabled={submitting}
            tabIndex={submitting ? -1 : undefined}
            className={`inline-flex items-center justify-center rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 ${
              submitting ? "pointer-events-none opacity-50" : ""
            }`}
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={
              submitting ||
              categoriesLoading ||
              categories.length === 0 ||
              !categoryId
            }
            aria-busy={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                {uploadingImages
                  ? "Uploading images..."
                  : "Creating product..."}
              </>
            ) : (
              <>
                <Plus size={18} />
                Create Product
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
