"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ShoppingBag,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Package,
  Truck,
  ShieldCheck,
  RotateCcw,
  ImageIcon,
  LoaderCircle,
  ShoppingCart,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type Product = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  brand: string | null;
  pricingType: "FIXED" | "AREA";
  unit: string;
  price: string | number;
  thickness: string | number | null;
  category: {
    id: string;
    name: string;
    slug: string;
    description?: string | null;
  };
  images: {
    id: string;
    imageUrl: string;
    altText: string | null;
    isPrimary: boolean;
  }[];
  inventory: {
    quantity: string | number;
    minStock: string | number;
  } | null;
};

type ProductResponse = {
  success: boolean;
  message: string;
  product: Product;
};

type CartResponse = {
  success: boolean;
  message: string;
  cart: {
    id: string;
    items: unknown[];
    itemCount: number;
    totalQuantity: number;
    subtotal: number;
  };
};

type CartMessage = {
  type: "success" | "error";
  text: string;
};

const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const formatPrice = (price: number) => priceFormatter.format(price);

const unitLabel = (unit: string) => unit.replaceAll("_", " ").toLowerCase();

export default function ProductDetailsPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");

  const [addingToCart, setAddingToCart] = useState(false);
  const [cartMessage, setCartMessage] = useState<CartMessage | null>(null);
  const [cartUpdated, setCartUpdated] = useState(false);

  // Load product details and cancel outdated requests.
  useEffect(() => {
    const controller = new AbortController();

    const fetchProduct = async () => {
      setLoading(true);
      setError("");
      setProduct(null);

      try {
        const response = await apiRequest<ProductResponse>(
          `/products/${encodeURIComponent(slug)}`,
          {
            signal: controller.signal,
          },
        );

        if (controller.signal.aborted) return;

        setProduct(response.product);
        setSelectedImage(0);
        setQuantity(1);
        setWidth("");
        setHeight("");
        setCartMessage(null);
        setCartUpdated(false);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load product details.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void fetchProduct();

    return () => {
      controller.abort();
    };
  }, [slug]);

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50">
        <LoaderCircle size={38} className="animate-spin text-orange-600" />
        <p className="mt-4 text-sm font-medium text-stone-500">
          Loading product details...
        </p>
      </main>
    );
  }

  if (error || !product) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-4 text-center">
        <Package size={48} className="text-stone-300" />
        <h1 className="mt-5 text-2xl font-bold text-stone-900">
          Product not found
        </h1>
        <p className="mt-2 text-sm text-stone-500">
          {error || "This product may have been removed or is unavailable."}
        </p>
        <Link
          href="/products"
          className="mt-6 rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white hover:bg-orange-700"
        >
          Browse Products
        </Link>
      </main>
    );
  }

  const images = product.images || [];
  const image = images[selectedImage];

  const price = Number(product.price);
  const validPrice = Number.isFinite(price) && price >= 0;

  const stock = Number(product.inventory?.quantity ?? 0);
  const inStock = Number.isFinite(stock) && stock > 0;

  const widthValue = Number(width);
  const heightValue = Number(height);

  const validDimensions =
    width.trim() !== "" &&
    height.trim() !== "" &&
    Number.isFinite(widthValue) &&
    Number.isFinite(heightValue) &&
    widthValue > 0 &&
    heightValue > 0;

  const calculatedArea = validDimensions ? (widthValue * heightValue) / 144 : 0;

  const area = Number.isFinite(calculatedArea) ? calculatedArea : 0;

  const areaQuantity = area * quantity;

  const totalPrice = validPrice
    ? product.pricingType === "AREA"
      ? areaQuantity * price
      : quantity * price
    : 0;

  const validTotalPrice = Number.isFinite(totalPrice) && totalPrice >= 0;

  const hasEnoughStock =
    product.pricingType === "AREA"
      ? Number.isFinite(areaQuantity) &&
        areaQuantity > 0 &&
        areaQuantity <= stock
      : quantity <= stock;

  const canAddToCart =
    inStock &&
    validPrice &&
    validTotalPrice &&
    quantity > 0 &&
    hasEnoughStock &&
    (product.pricingType !== "AREA" ||
      (validDimensions && area > 0 && Number.isFinite(areaQuantity)));

  const decreaseQuantity = () => {
    setQuantity((current) => Math.max(1, current - 1));
    setCartMessage(null);
    setCartUpdated(false);
  };

  const increaseQuantity = () => {
    setQuantity((current) => Math.min(100, current + 1));
    setCartMessage(null);
    setCartUpdated(false);
  };

  // Add product to the customer's shopping cart.
  const handleAddToCart = async () => {
    if (!canAddToCart || addingToCart) return;

    setAddingToCart(true);
    setCartMessage(null);
    setCartUpdated(false);

    try {
      const payload: {
        productId: string;
        quantity: number;
        width?: number;
        height?: number;
      } = {
        productId: product.id,
        quantity,
      };

      if (product.pricingType === "AREA") {
        payload.width = widthValue;
        payload.height = heightValue;
      }

      const response = await apiRequest<CartResponse>("/cart/items", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setCartMessage({
        type: "success",
        text: response.message || "Product added to cart successfully.",
      });

      setCartUpdated(true);
    } catch (err) {
      setCartMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to add product to cart. Please try again.",
      });
    } finally {
      setAddingToCart(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white">
              <ShoppingBag size={21} />
            </div>
            <span className="text-2xl font-extrabold tracking-tight text-stone-900">
              Build<span className="text-orange-600">Mart</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-semibold text-stone-600 md:flex">
            <Link href="/" className="hover:text-orange-600">
              Home
            </Link>
            <Link href="/products" className="text-orange-600">
              Products
            </Link>
            <Link href="/orders" className="hover:text-orange-600">
              My Orders
            </Link>
            <Link href="/dashboard" className="hover:text-orange-600">
              My Account
            </Link>
          </nav>

          <Link
            href="/login"
            className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
          >
            Login
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="mb-7 flex flex-wrap items-center gap-2 text-sm text-stone-500">
          <Link href="/" className="hover:text-orange-600">
            Home
          </Link>
          <span>/</span>
          <Link href="/products" className="hover:text-orange-600">
            Products
          </Link>
          <span>/</span>
          <Link
            href={`/products?category=${product.category.slug}`}
            className="hover:text-orange-600"
          >
            {product.category.name}
          </Link>
          <span>/</span>
          <span className="font-semibold text-stone-800">{product.name}</span>
        </div>

        {/* Product details */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          {/* Image gallery */}
          <div>
            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-white">
              {image?.imageUrl ? (
                <Image
                  src={image.imageUrl}
                  alt={image.altText || product.name}
                  fill
                  priority={selectedImage === 0}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-contain p-5"
                />
              ) : (
                <div className="flex flex-col items-center text-stone-300">
                  <ImageIcon size={64} />
                  <p className="mt-3 text-sm">No product image available</p>
                </div>
              )}

              {images.length > 1 && (
                <>
                  <button
                    onClick={() =>
                      setSelectedImage((current) =>
                        current === 0 ? images.length - 1 : current - 1,
                      )
                    }
                    aria-label="Previous image"
                    className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-md hover:text-orange-600"
                  >
                    <ChevronLeft size={22} />
                  </button>

                  <button
                    onClick={() =>
                      setSelectedImage(
                        (current) => (current + 1) % images.length,
                      )
                    }
                    aria-label="Next image"
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-md hover:text-orange-600"
                  >
                    <ChevronRight size={22} />
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="mt-4 flex flex-wrap gap-3">
                {images.map((item, index) => (
                  <button
                    key={item.id}
                    onClick={() => setSelectedImage(index)}
                    aria-label={`View product image ${index + 1}`}
                    aria-pressed={selectedImage === index}
                    className={`relative h-20 w-20 overflow-hidden rounded-xl border-2 bg-white ${
                      selectedImage === index
                        ? "border-orange-600"
                        : "border-stone-200"
                    }`}
                  >
                    <Image
                      src={item.imageUrl}
                      alt={item.altText || product.name}
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product information */}
          <div>
            <Link
              href={`/products?category=${product.category.slug}`}
              className="inline-flex rounded-full bg-orange-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-orange-700 hover:bg-orange-100"
            >
              {product.category.name}
            </Link>

            <h1 className="mt-4 text-3xl font-extrabold leading-tight text-stone-900 sm:text-4xl">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-stone-500">
              <span>
                SKU: <strong className="text-stone-800">{product.sku}</strong>
              </span>

              {product.brand && (
                <span>
                  Brand:{" "}
                  <strong className="text-stone-800">{product.brand}</strong>
                </span>
              )}
            </div>

            {/* Price */}
            <div className="mt-7 rounded-2xl border border-orange-100 bg-orange-50 p-5">
              <p className="text-sm font-medium text-stone-600">
                Product Price
              </p>

              <p className="mt-2 text-3xl font-extrabold text-orange-600">
                {formatPrice(price)}
                <span className="ml-2 text-sm font-semibold text-stone-500">
                  / {unitLabel(product.unit)}
                </span>
              </p>

              {product.pricingType === "AREA" && (
                <p className="mt-2 text-xs text-stone-500">
                  Area-based pricing. Final amount depends on the dimensions
                  entered below.
                </p>
              )}
            </div>

            {/* Stock */}
            <div className="mt-6 flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  inStock ? "bg-green-500" : "bg-red-500"
                }`}
              />

              <span
                className={`text-sm font-bold ${
                  inStock ? "text-green-700" : "text-red-600"
                }`}
              >
                {inStock ? "In Stock" : "Currently Out of Stock"}
              </span>

              {inStock && (
                <span className="text-xs text-stone-500">
                  ({stock} {unitLabel(product.unit)} available)
                </span>
              )}
            </div>

            {/* Description */}
            <div className="mt-7">
              <h2 className="font-bold text-stone-900">Product Description</h2>

              <p className="mt-2 whitespace-pre-line text-sm leading-7 text-stone-600">
                {product.description || "No description available."}
              </p>
            </div>

            {/* Specifications */}
            <div className="mt-7 border-t border-stone-200 pt-6">
              <h2 className="font-bold text-stone-900">
                Product Specifications
              </h2>

              <div className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white px-4">
                <div className="flex justify-between gap-4 py-3 text-sm">
                  <span className="text-stone-500">Product Name</span>
                  <span className="text-right font-semibold text-stone-800">
                    {product.name}
                  </span>
                </div>

                <div className="flex justify-between gap-4 py-3 text-sm">
                  <span className="text-stone-500">Brand</span>
                  <span className="text-right font-semibold text-stone-800">
                    {product.brand || "Not specified"}
                  </span>
                </div>

                <div className="flex justify-between gap-4 py-3 text-sm">
                  <span className="text-stone-500">Category</span>
                  <span className="text-right font-semibold text-stone-800">
                    {product.category.name}
                  </span>
                </div>

                <div className="flex justify-between gap-4 py-3 text-sm">
                  <span className="text-stone-500">Measurement Unit</span>
                  <span className="text-right font-semibold text-stone-800">
                    {unitLabel(product.unit)}
                  </span>
                </div>

                <div className="flex justify-between gap-4 py-3 text-sm">
                  <span className="text-stone-500">Pricing Type</span>
                  <span className="text-right font-semibold text-stone-800">
                    {product.pricingType === "AREA"
                      ? "Area Based"
                      : "Fixed Price"}
                  </span>
                </div>

                {product.thickness && (
                  <div className="flex justify-between gap-4 py-3 text-sm">
                    <span className="text-stone-500">Thickness</span>
                    <span className="text-right font-semibold text-stone-800">
                      {product.thickness} mm
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Purchase section */}
            <div className="mt-7 rounded-2xl border border-stone-200 bg-white p-5">
              <h2 className="font-bold text-stone-900">
                Purchase This Product
              </h2>

              {/* Area dimensions */}
              {product.pricingType === "AREA" && (
                <div className="mt-5">
                  <p className="mb-3 text-sm font-semibold text-stone-700">
                    Enter dimensions (in inches)
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-stone-600">
                        Width (inches)
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={width}
                        onChange={(event) => {
                          setWidth(event.target.value);
                          setCartMessage(null);
                          setCartUpdated(false);
                        }}
                        placeholder="Enter width"
                        className="w-full rounded-lg border border-stone-300 px-3 py-3 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-orange-500"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-stone-600">
                        Height (inches)
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={height}
                        onChange={(event) => {
                          setHeight(event.target.value);
                          setCartMessage(null);
                          setCartUpdated(false);
                        }}
                        placeholder="Enter height"
                        className="w-full rounded-lg border border-stone-300 px-3 py-3 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-orange-500"
                      />
                    </div>
                  </div>

                  {area > 0 && (
                    <div className="mt-4 rounded-lg bg-stone-50 p-3 text-sm">
                      <div className="flex justify-between text-stone-600">
                        <span>Area per item</span>
                        <strong className="text-stone-900">
                          {area.toFixed(3)} sq. ft.
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Quantity */}
              <div className="mt-5 flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-stone-700">
                  Quantity
                </span>

                <div className="flex items-center rounded-lg border border-stone-300">
                  <button
                    onClick={decreaseQuantity}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="p-3 text-stone-600 hover:text-orange-600 disabled:opacity-40"
                  >
                    <Minus size={16} />
                  </button>

                  <span className="min-w-10 text-center text-sm font-bold text-stone-900">
                    {quantity}
                  </span>

                  <button
                    onClick={increaseQuantity}
                    disabled={quantity >= 100}
                    aria-label="Increase quantity"
                    className="p-3 text-stone-600 hover:text-orange-600 disabled:opacity-40"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              {/* Total */}
              <div className="mt-5 flex items-center justify-between border-t border-stone-200 pt-5">
                <span className="text-sm font-semibold text-stone-600">
                  Estimated Total
                </span>

                <span className="text-2xl font-extrabold text-orange-600">
                  {formatPrice(totalPrice)}
                </span>
              </div>

              {product.pricingType === "AREA" && area > 0 && (
                <p className="mt-2 text-right text-xs text-stone-500">
                  {area.toFixed(3)} sq. ft. × {quantity} × {formatPrice(price)}
                </p>
              )}

              {!hasEnoughStock && inStock && (
                <p className="mt-3 text-sm font-medium text-red-600">
                  Requested quantity exceeds available stock.
                </p>
              )}

              {!validPrice && (
                <p className="mt-3 text-sm font-medium text-red-600">
                  Product pricing is currently unavailable.
                </p>
              )}

              {/* Add to Cart */}
              <button
                disabled={!canAddToCart || addingToCart}
                onClick={handleAddToCart}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-4 text-sm font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-stone-300"
              >
                {addingToCart ? (
                  <>
                    <LoaderCircle size={19} className="animate-spin" />
                    Adding to Cart...
                  </>
                ) : (
                  <>
                    <ShoppingCart size={19} />
                    {!inStock
                      ? "Out of Stock"
                      : !validPrice
                        ? "Price Unavailable"
                        : !validDimensions && product.pricingType === "AREA"
                          ? "Enter Dimensions"
                          : !hasEnoughStock
                            ? "Insufficient Stock"
                            : "Add to Cart"}
                  </>
                )}
              </button>

              {/* Success / Error message */}
              {cartMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`mt-4 flex items-start gap-3 rounded-xl border p-4 ${
                    cartMessage.type === "success"
                      ? "border-green-200 bg-green-50 text-green-800"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {cartMessage.type === "success" ? (
                    <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
                  ) : (
                    <AlertCircle size={20} className="mt-0.5 shrink-0" />
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{cartMessage.text}</p>

                    {cartUpdated && (
                      <Link
                        href="/cart"
                        className="mt-2 inline-flex items-center gap-1 text-sm font-bold underline underline-offset-4 hover:text-green-950"
                      >
                        View Cart
                        <ShoppingCart size={15} />
                      </Link>
                    )}
                  </div>
                </div>
              )}

              <p className="mt-3 text-center text-xs text-stone-400">
                Your cart will be updated with the selected product and
                quantity.
              </p>
            </div>

            {/* Benefits */}
            <div className="mt-6 grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-stone-200 bg-white p-3 text-center">
                <ShieldCheck className="mx-auto text-orange-600" size={22} />
                <p className="mt-2 text-xs font-semibold text-stone-700">
                  Quality Products
                </p>
              </div>

              <div className="rounded-xl border border-stone-200 bg-white p-3 text-center">
                <Truck className="mx-auto text-orange-600" size={22} />
                <p className="mt-2 text-xs font-semibold text-stone-700">
                  Delivery Options
                </p>
              </div>

              <div className="rounded-xl border border-stone-200 bg-white p-3 text-center">
                <RotateCcw className="mx-auto text-orange-600" size={22} />
                <p className="mt-2 text-xs font-semibold text-stone-700">
                  Customer Support
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-stone-200 pt-7">
          <Link
            href="/products"
            className="inline-flex items-center gap-2 text-sm font-bold text-orange-600 hover:text-orange-700"
          >
            <ArrowLeft size={17} />
            Back to All Products
          </Link>
        </div>
      </div>

      <footer className="mt-10 bg-stone-900 py-8 text-center text-sm text-stone-400">
        © {new Date().getFullYear()} BuildMart. All rights reserved.
      </footer>
    </main>
  );
}
