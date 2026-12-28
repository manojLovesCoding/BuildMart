"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Boxes,
  ImageIcon,
  Loader2,
  Package,
  Tag,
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

type ProductImage = {
  id: string;
  imageUrl: string;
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
  category?: {
    id: string;
    name: string;
    slug: string;
  };
  pricingType: PricingType;
  unit: MeasurementUnit;
  price: string | number;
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

const UNIT_LABELS: Record<MeasurementUnit, string> = {
  SQ_FT: "Square Feet",
  SHEET: "Sheet",
  PIECE: "Piece",
  PACKET: "Packet",
  BOX: "Box",
  KG: "Kilogram",
  LITRE: "Litre",
  METER: "Meter",
};

function formatPrice(value: string | number): string {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "—";
  }

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatQuantity(value: string | number): string {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "0";
  }

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(amount);
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-stone-50 p-4">
      <p className="text-xs font-medium text-stone-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-stone-900">
        {value || "—"}
      </p>
    </div>
  );
}

export default function EmployeeProductDetailsPage() {
  const params = useParams<{ id: string }>();
  const productId = params.id;

  const [product, setProduct] = useState<ProductDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProduct() {
      setLoading(true);
      setError("");

      try {
        const response = await apiRequest<ProductResponse>(
          `/employee/products/${encodeURIComponent(productId)}`,
        );

        if (active) {
          setProduct(response.product);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load product details.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    if (productId) {
      void loadProduct();
    }

    return () => {
      active = false;
    };
  }, [productId]);

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
        <span className="ml-3 text-sm text-stone-600">
          Loading product details...
        </span>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        <Link
          href="/employee/products"
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-orange-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Products
        </Link>

        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
        >
          {error || "Product not found."}
        </div>
      </div>
    );
  }

  const stockQuantity = Number(product.inventory?.quantity ?? 0);
  const minimumStock = Number(product.inventory?.minStock ?? 0);
  const isLowStock =
    Number.isFinite(stockQuantity) &&
    Number.isFinite(minimumStock) &&
    stockQuantity <= minimumStock;

  const sortedImages = [...(product.images ?? [])].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary),
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <div>
        <Link
          href="/employee/products"
          className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-orange-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Products
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              {product.name}
            </h1>
            <p className="mt-1 text-sm text-stone-500">
              Product information and inventory overview.
            </p>
          </div>

          <span className="inline-flex w-fit items-center rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
            Active Product
          </span>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="grid gap-0 md:grid-cols-2">
          <div className="bg-stone-50 p-5 sm:p-6">
            {sortedImages.length > 0 ? (
              <div className="space-y-3">
                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sortedImages[0].imageUrl}
                    alt={sortedImages[0].altText || product.name}
                    className="h-full w-full object-contain"
                  />

                  {sortedImages[0].isPrimary && (
                    <span className="absolute left-3 top-3 rounded-full bg-orange-600 px-3 py-1 text-xs font-semibold text-white">
                      Primary Image
                    </span>
                  )}
                </div>

                {sortedImages.length > 1 && (
                  <div className="grid grid-cols-4 gap-2">
                    {sortedImages.slice(1).map((image) => (
                      <div
                        key={image.id}
                        className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-stone-200 bg-white"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={image.imageUrl}
                          alt={image.altText || product.name}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-200 bg-white text-stone-400">
                <ImageIcon className="h-12 w-12" />
                <p className="mt-3 text-sm font-medium">
                  No product images available
                </p>
              </div>
            )}
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-stone-400">
                Selling Price
              </p>
              <p className="mt-2 text-3xl font-bold text-orange-600">
                {formatPrice(product.price)}
              </p>
              <p className="mt-1 text-sm text-stone-500">
                Per {UNIT_LABELS[product.unit] ?? product.unit}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <DetailItem label="SKU" value={product.sku} />
              <DetailItem
                label="Brand"
                value={product.brand || "Not specified"}
              />
              <DetailItem
                label="Pricing Type"
                value={
                  product.pricingType === "AREA" ? "Area Based" : "Fixed Price"
                }
              />
              <DetailItem
                label="Measurement Unit"
                value={UNIT_LABELS[product.unit] ?? product.unit}
              />
              <DetailItem
                label="Category"
                value={product.category?.name || "—"}
              />
              <DetailItem
                label="Thickness"
                value={
                  product.thickness === null
                    ? "Not specified"
                    : String(product.thickness)
                }
              />
            </div>

            <div
              className={`rounded-xl border p-4 ${
                isLowStock
                  ? "border-amber-200 bg-amber-50"
                  : "border-green-200 bg-green-50"
              }`}
            >
              <div className="flex items-center gap-2">
                <Boxes
                  className={`h-5 w-5 ${
                    isLowStock ? "text-amber-600" : "text-green-600"
                  }`}
                />
                <p className="text-sm font-semibold text-stone-900">
                  Inventory Status
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-stone-500">Available Stock</p>
                  <p className="mt-1 text-xl font-bold text-stone-900">
                    {formatQuantity(stockQuantity)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-stone-500">Minimum Stock</p>
                  <p className="mt-1 text-xl font-bold text-stone-900">
                    {formatQuantity(minimumStock)}
                  </p>
                </div>
              </div>

              <p
                className={`mt-3 text-xs font-semibold ${
                  isLowStock ? "text-amber-700" : "text-green-700"
                }`}
              >
                {isLowStock
                  ? "Low stock — attention required"
                  : "Stock level is healthy"}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-xl bg-orange-100 p-2 text-orange-600">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-semibold text-stone-900">
              Product Information
            </h2>
            <p className="text-xs text-stone-500">
              Additional catalogue details.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <DetailItem label="Product Name" value={product.name} />
          <DetailItem label="SKU" value={product.sku} />
          <DetailItem label="Slug" value={product.slug} />
          <DetailItem label="Category" value={product.category?.name || "—"} />
          <DetailItem label="Brand" value={product.brand || "Not specified"} />
          <DetailItem
            label="Pricing Type"
            value={
              product.pricingType === "AREA" ? "Area Based" : "Fixed Price"
            }
          />
        </div>

        <div className="mt-4 rounded-xl bg-stone-50 p-4">
          <p className="text-xs font-medium text-stone-500">Description</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-stone-700">
            {product.description || "No description available."}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-xl bg-orange-100 p-2 text-orange-600">
            <Tag className="h-5 w-5 text-orange-600" />
          </div>
          <div>
            <h2 className="font-semibold text-stone-900">
              Pricing and Stock Summary
            </h2>
            <p className="text-xs text-stone-500">Read-only product values.</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem
            label="Selling Price"
            value={formatPrice(product.price)}
          />
          <DetailItem
            label="Measurement Unit"
            value={UNIT_LABELS[product.unit] ?? product.unit}
          />
          <DetailItem
            label="Pricing Method"
            value={
              product.pricingType === "AREA" ? "Area Based" : "Fixed Price"
            }
          />
          <DetailItem
            label="Available Quantity"
            value={formatQuantity(stockQuantity)}
          />
          <DetailItem
            label="Minimum Stock Threshold"
            value={formatQuantity(minimumStock)}
          />
          <DetailItem
            label="Thickness"
            value={
              product.thickness === null
                ? "Not specified"
                : String(product.thickness)
            }
          />
        </div>
      </section>

      <div className="flex justify-start">
        <Link
          href="/employee/products"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Products
        </Link>
      </div>
    </div>
  );
}
