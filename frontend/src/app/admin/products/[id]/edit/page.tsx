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
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ImagePlus,
  Loader2,
  Package,
  Save,
  Star,
  Trash2,
  UploadCloud,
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
  isActive: boolean;
};

type ProductImage = {
  id: string;
  imageUrl: string;
  publicId: string | null;
  altText: string | null;
  isPrimary: boolean;
  createdAt: string;
};

type ProductDetails = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  brand: string | null;
  categoryId: string;
  pricingType: PricingType;
  unit: MeasurementUnit;
  price: string | number;
  costPrice: string | number | null;
  thickness: string | number | null;
  isActive: boolean;
  inventory: {
    id: string;
    quantity: string | number;
    minStock: string | number;
  } | null;
  images: ProductImage[];
};

type ProductResponse = {
  success: boolean;
  message: string;
  product: ProductDetails;
};

type CategoriesResponse = {
  success: boolean;
  categories: Category[];
};

type CloudinarySignatureResponse = {
  success: boolean;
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

type ImageDraft = {
  id: string;
  previewUrl: string;
  altText: string;
  isPrimary: boolean;
  existingImageId?: string;
  imageUrl?: string;
  publicId?: string | null;
  file?: File;
};

const MAX_IMAGES = 8;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const UNIT_OPTIONS: { value: MeasurementUnit; label: string }[] = [
  { value: "SQ_FT", label: "Square Feet" },
  { value: "SHEET", label: "Sheet" },
  { value: "PIECE", label: "Piece" },
  { value: "PACKET", label: "Packet" },
  { value: "BOX", label: "Box" },
  { value: "KG", label: "Kilogram" },
  { value: "LITRE", label: "Litre" },
  { value: "METER", label: "Meter" },
];

const inputClass =
  "w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:cursor-not-allowed disabled:bg-stone-100";

const labelClass = "mb-2 block text-sm font-medium text-stone-700";

export default function EditProductPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const productId = params.id;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);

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

  const [stockQuantity, setStockQuantity] = useState("0");
  const [minStock, setMinStock] = useState("0");

  const [images, setImages] = useState<ImageDraft[]>([]);
  const [imagesChanged, setImagesChanged] = useState(false);

  const imagesRef = useRef<ImageDraft[]>([]);
  const previewUrlsRef = useRef<Set<string>>(new Set());
  const submittingRef = useRef(false);

  const updateImages = useCallback(
    (updater: (current: ImageDraft[]) => ImageDraft[]) => {
      const nextImages = updater(imagesRef.current);

      imagesRef.current = nextImages;
      setImages(nextImages);
    },
    [],
  );

  const createPreviewUrl = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    previewUrlsRef.current.add(url);
    return url;
  }, []);

  const revokePreviewUrl = useCallback((url: string) => {
    if (previewUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      previewUrlsRef.current.delete(url);
    }
  }, []);

  // Release all locally created image previews when the page unmounts.
  useEffect(() => {
    const previewUrls = previewUrlsRef.current;

    return () => {
      previewUrls.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      previewUrls.clear();
    };
  }, []);

  // Load product details independently from categories.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;

      setLoading(true);
      setError("");

      try {
        const response = await apiRequest<ProductResponse>(
          `/admin/products/${encodeURIComponent(productId)}`,
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        const product = response.product;

        setName(product.name);
        setSku(product.sku);
        setBrand(product.brand ?? "");
        setDescription(product.description ?? "");
        setCategoryId(product.categoryId);

        setPricingType(product.pricingType);
        setUnit(product.unit);
        setPrice(String(product.price));

        setCostPrice(
          product.costPrice === null ? "" : String(product.costPrice),
        );

        setThickness(
          product.thickness === null ? "" : String(product.thickness),
        );

        setStockQuantity(String(product.inventory?.quantity ?? 0));
        setMinStock(String(product.inventory?.minStock ?? 0));

        const existingImages: ImageDraft[] = product.images.map((image) => ({
          id: image.id,
          existingImageId: image.id,
          previewUrl: image.imageUrl,
          imageUrl: image.imageUrl,
          publicId: image.publicId,
          altText: image.altText ?? "",
          isPrimary: image.isPrimary,
        }));

        updateImages(() => existingImages);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load product details.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    });

    return () => controller.abort();
  }, [productId, updateImages]);

  // Categories are optional for loading the product itself.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;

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
      }
    });

    return () => controller.abort();
  }, []);

  async function handleImageSelection(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (selectedFiles.length === 0) return;

    setError("");

    const availableSlots = MAX_IMAGES - imagesRef.current.length;

    if (availableSlots <= 0) {
      setError(`You can upload a maximum of ${MAX_IMAGES} images.`);
      return;
    }

    const filesToAdd = selectedFiles.slice(0, availableSlots);
    const newImages: ImageDraft[] = [];

    for (const file of filesToAdd) {
      if (!file.type.startsWith("image/")) {
        setError(`${file.name} is not a valid image file.`);
        continue;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        setError(`${file.name} exceeds the 5 MB image limit.`);
        continue;
      }

      try {
        const previewUrl = createPreviewUrl(file);

        newImages.push({
          id: crypto.randomUUID(),
          previewUrl,
          altText: "",
          isPrimary: false,
          file,
        });
      } catch {
        setError(`Unable to preview ${file.name}.`);
      }
    }

    if (newImages.length > 0) {
      updateImages((current) => {
        const combined = [...current, ...newImages];

        if (!combined.some((image) => image.isPrimary)) {
          combined[0] = {
            ...combined[0],
            isPrimary: true,
          };
        }

        return combined;
      });

      setImagesChanged(true);
    }

    if (selectedFiles.length > availableSlots) {
      setError(`Only ${availableSlots} additional image(s) can be added.`);
    }
  }

  function removeImage(imageId: string) {
    const imageToRemove = imagesRef.current.find(
      (image) => image.id === imageId,
    );

    if (imageToRemove?.file) {
      revokePreviewUrl(imageToRemove.previewUrl);
    }

    updateImages((current) => {
      const remaining = current.filter((image) => image.id !== imageId);

      if (remaining.length > 0 && !remaining.some((image) => image.isPrimary)) {
        remaining[0] = {
          ...remaining[0],
          isPrimary: true,
        };
      }

      return remaining;
    });

    setImagesChanged(true);
  }

  function setPrimaryImage(imageId: string) {
    updateImages((current) =>
      current.map((image) => ({
        ...image,
        isPrimary: image.id === imageId,
      })),
    );

    setImagesChanged(true);
  }

  function updateImageAltText(imageId: string, altText: string) {
    updateImages((current) =>
      current.map((image) =>
        image.id === imageId ? { ...image, altText } : image,
      ),
    );

    setImagesChanged(true);
  }

  async function uploadImageToCloudinary(
    file: File,
  ): Promise<CloudinaryUploadResponse> {
    const signatureResponse = await apiRequest<CloudinarySignatureResponse>(
      "/cloudinary/signature",
      {
        method: "POST",
      },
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
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current) return;

    setError("");

    if (!name.trim() || !sku.trim() || !categoryId || !price) {
      setError("Please complete all required fields.");
      return;
    }

    const parsedPrice = Number(price);

    const parsedCostPrice =
      costPrice.trim() === "" ? undefined : Number(costPrice);

    const parsedThickness =
      thickness.trim() === "" ? undefined : Number(thickness);

    const parsedMinStock = Number(minStock);

    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError("Price must be a valid number greater than zero.");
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

    if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
      setError("Minimum stock must be a valid non-negative number.");
      return;
    }

    const currentImages = imagesRef.current;

    if (currentImages.length > MAX_IMAGES) {
      setError(`You can have a maximum of ${MAX_IMAGES} images.`);
      return;
    }

    if (
      imagesChanged &&
      currentImages.some((image) => !image.file && !image.publicId)
    ) {
      setError(
        "One or more existing images do not have a Cloudinary public ID. Remove those images and replace them before saving image changes.",
      );
      return;
    }

    if (
      imagesChanged &&
      currentImages.length > 0 &&
      !currentImages.some((image) => image.isPrimary)
    ) {
      setError("Please select a primary product image.");
      return;
    }

    submittingRef.current = true;
    setSaving(true);

    try {
      let updatedImages: ProductImagePayload[] | undefined;

      if (imagesChanged) {
        const uploadedImages: ProductImagePayload[] = [];

        for (const image of currentImages) {
          let imageUrl = image.imageUrl;
          let publicId = image.publicId;

          if (image.file) {
            const uploadResult = await uploadImageToCloudinary(image.file);

            imageUrl = uploadResult.secure_url;
            publicId = uploadResult.public_id;

            // Persist successful uploads locally so a retry does not
            // upload the same image again.
            updateImages((current) =>
              current.map((currentImage) =>
                currentImage.id === image.id
                  ? {
                      ...currentImage,
                      imageUrl,
                      publicId,
                      file: undefined,
                    }
                  : currentImage,
              ),
            );
          }

          if (!imageUrl || !publicId) {
            throw new Error(
              "An image is missing its Cloudinary URL or public ID.",
            );
          }

          uploadedImages.push({
            imageUrl,
            publicId,
            altText: image.altText.trim(),
            isPrimary: image.isPrimary,
          });
        }

        updatedImages = uploadedImages;
      }

      const payload: Record<string, unknown> = {
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        categoryId,
        pricingType,
        unit,
        price: parsedPrice,
        minStock: parsedMinStock,
        brand: brand.trim() || null,
        description: description.trim() || null,
        costPrice: parsedCostPrice ?? null,
        thickness: parsedThickness ?? null,
      };

      if (updatedImages !== undefined) {
        payload.images = updatedImages;
      }

      await apiRequest<ProductResponse>(
        `/admin/products/${encodeURIComponent(productId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );

      router.push("/admin/products");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update the product.",
      );
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div
        className="flex min-h-[400px] items-center justify-center"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
        <span className="ml-3 text-sm text-stone-600">
          Loading product details...
        </span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/products"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-orange-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Products
          </Link>

          <h1 className="text-2xl font-bold text-stone-900">Edit Product</h1>

          <p className="mt-1 text-sm text-stone-500">
            Update product information, pricing, inventory settings, and images.
          </p>
        </div>

        <span
          className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ${
            categories.length > 0
              ? "bg-stone-100 text-stone-600"
              : "bg-amber-100 text-amber-700"
          }`}
        >
          {categories.length} active categories available
        </span>
      </div>

      {categoryError && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          Category list unavailable: {categoryError}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{error}</span>

          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
            className="shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6" aria-busy={saving}>
        <fieldset disabled={saving} className="space-y-6">
          {/* Basic Information */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-orange-100 p-2 text-orange-600">
                <Package className="h-5 w-5" />
              </div>

              <div>
                <h2 className="font-semibold text-stone-900">
                  Basic Information
                </h2>
                <p className="text-xs text-stone-500">
                  Product identity and catalogue details.
                </p>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="product-name" className={labelClass}>
                  Product Name <span className="text-red-500">*</span>
                </label>

                <input
                  id="product-name"
                  className={inputClass}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter product name"
                  required
                />
              </div>

              <div>
                <label htmlFor="product-sku" className={labelClass}>
                  SKU <span className="text-red-500">*</span>
                </label>

                <input
                  id="product-sku"
                  className={inputClass}
                  value={sku}
                  onChange={(event) => setSku(event.target.value)}
                  placeholder="Enter SKU"
                  required
                />
              </div>

              <div>
                <label htmlFor="product-brand" className={labelClass}>
                  Brand
                </label>

                <input
                  id="product-brand"
                  className={inputClass}
                  value={brand}
                  onChange={(event) => setBrand(event.target.value)}
                  placeholder="Enter brand"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="product-category" className={labelClass}>
                  Category <span className="text-red-500">*</span>
                </label>

                <select
                  id="product-category"
                  className={inputClass}
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  required
                >
                  <option value="">Select category</option>

                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="product-description" className={labelClass}>
                  Description
                </label>

                <textarea
                  id="product-description"
                  className={`${inputClass} min-h-28 resize-y`}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Describe the product..."
                  rows={4}
                />
              </div>
            </div>
          </section>

          {/* Pricing Information */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5">
              <h2 className="font-semibold text-stone-900">
                Pricing Information
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                Configure how this product is priced and sold.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="pricing-type" className={labelClass}>
                  Pricing Type <span className="text-red-500">*</span>
                </label>

                <select
                  id="pricing-type"
                  className={inputClass}
                  value={pricingType}
                  onChange={(event) =>
                    setPricingType(event.target.value as PricingType)
                  }
                >
                  <option value="FIXED">Fixed Price</option>
                  <option value="AREA">Area Based</option>
                </select>
              </div>

              <div>
                <label htmlFor="measurement-unit" className={labelClass}>
                  Measurement Unit <span className="text-red-500">*</span>
                </label>

                <select
                  id="measurement-unit"
                  className={inputClass}
                  value={unit}
                  onChange={(event) =>
                    setUnit(event.target.value as MeasurementUnit)
                  }
                >
                  {UNIT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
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
                  className={inputClass}
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="0.00"
                  required
                />
              </div>

              <div>
                <label htmlFor="cost-price" className={labelClass}>
                  Cost Price (₹)
                </label>

                <input
                  id="cost-price"
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={costPrice}
                  onChange={(event) => setCostPrice(event.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div>
                <label htmlFor="product-thickness" className={labelClass}>
                  Thickness
                </label>

                <input
                  id="product-thickness"
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={thickness}
                  onChange={(event) => setThickness(event.target.value)}
                  placeholder="Enter thickness"
                />
              </div>
            </div>
          </section>

          {/* Inventory Information */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5">
              <h2 className="font-semibold text-stone-900">
                Inventory Information
              </h2>

              <p className="mt-1 text-xs text-stone-500">
                Current quantity is read-only here. Update the minimum stock
                threshold below.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="current-stock" className={labelClass}>
                  Current Stock Quantity
                </label>

                <input
                  id="current-stock"
                  className={inputClass}
                  value={stockQuantity}
                  readOnly
                  disabled
                />

                <p className="mt-1 text-xs text-stone-400">
                  Manage stock changes through inventory management.
                </p>
              </div>

              <div>
                <label htmlFor="minimum-stock" className={labelClass}>
                  Minimum Stock
                </label>

                <input
                  id="minimum-stock"
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={minStock}
                  onChange={(event) => setMinStock(event.target.value)}
                />
              </div>
            </div>
          </section>

          {/* Product Images */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-stone-900">Product Images</h2>

                <p className="mt-1 text-xs text-stone-500">
                  Existing images are preserved unless you change this section.
                </p>
              </div>

              <label
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-orange-200 px-4 py-2.5 text-sm font-semibold text-orange-700 transition hover:bg-orange-50 ${
                  saving || images.length >= MAX_IMAGES
                    ? "pointer-events-none opacity-50"
                    : ""
                }`}
              >
                <ImagePlus className="h-4 w-4" />
                Add Images
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleImageSelection}
                  disabled={saving || images.length >= MAX_IMAGES}
                />
              </label>
            </div>

            <p className="mb-4 text-xs text-stone-500">
              Maximum {MAX_IMAGES} images. Each image must be 5 MB or smaller.
              Select one primary image.
            </p>

            {images.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-stone-200 px-5 py-10 text-center">
                <UploadCloud className="mx-auto mb-3 h-8 w-8 text-stone-400" />

                <p className="text-sm font-medium text-stone-700">
                  No product images
                </p>

                <p className="mt-1 text-xs text-stone-500">
                  Add images to display this product in the catalogue.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {images.map((image, index) => (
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
                        alt={image.altText || name || "Product image"}
                        className="h-full w-full object-contain"
                      />

                      {image.isPrimary && (
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-orange-600 px-2.5 py-1 text-xs font-semibold text-white">
                          <Star className="h-3 w-3 fill-current" />
                          Primary
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => removeImage(image.id)}
                        disabled={saving}
                        aria-label={`Remove image ${index + 1}`}
                        className="absolute right-2 top-2 rounded-lg bg-white/95 p-2 text-red-600 shadow transition hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-3 p-3">
                      <input
                        className={inputClass}
                        value={image.altText}
                        onChange={(event) =>
                          updateImageAltText(image.id, event.target.value)
                        }
                        placeholder="Image alt text"
                        aria-label={`Alt text for image ${index + 1}`}
                      />

                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-stone-500">
                          {image.file ? "New image" : "Existing image"}
                        </span>

                        {!image.isPrimary && (
                          <button
                            type="button"
                            onClick={() => setPrimaryImage(image.id)}
                            className="shrink-0 text-xs font-semibold text-orange-600 hover:text-orange-700"
                          >
                            Set as primary
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-4 text-xs text-stone-400">
              New images are uploaded to Cloudinary only when you save the
              product.
            </p>
          </section>
        </fieldset>

        {/* Form actions */}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            href="/admin/products"
            aria-disabled={saving}
            onClick={(event) => {
              if (saving) event.preventDefault();
            }}
            className={`inline-flex items-center justify-center rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 ${
              saving ? "pointer-events-none opacity-50" : ""
            }`}
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving Product...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Changes
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
