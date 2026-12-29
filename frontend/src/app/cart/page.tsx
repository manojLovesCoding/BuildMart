"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ShoppingBag,
  ArrowLeft,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Package,
  LoaderCircle,
  ImageIcon,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";

import { apiRequest } from "@/lib/api";
import ProtectedRoute from "@/components/auth/ProtectedRoute";

type CartProduct = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  brand: string | null;
  pricingType: "FIXED" | "AREA";
  unit: string;
  price: string | number;
  isActive: boolean;
  images: {
    id: string;
    imageUrl: string;
    altText: string | null;
    isPrimary: boolean;
  }[];
  inventory: {
    quantity: string | number;
  } | null;
};

type CartItem = {
  id: string;
  productId: string;
  quantity: string | number;
  width: string | number | null;
  height: string | number | null;
  areaPerUnit: string | number | null;
  totalArea: string | number | null;
  unitPrice: string | number;
  subtotal: string | number;
  product: CartProduct;
};

type Cart = {
  id: string;
  items: CartItem[];
  itemCount: number;
  totalQuantity: number;
  subtotal: number;
};

type CartResponse = {
  success: boolean;
  message: string;
  cart: Cart;
};

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const formatPrice = (price: number) => inrFormatter.format(price);

const unitLabel = (unit: string) => unit.replaceAll("_", " ").toLowerCase();

function CartContent() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingItem, setUpdatingItem] = useState<string | null>(null);
  const [removingItem, setRemovingItem] = useState<string | null>(null);
  const [clearingCart, setClearingCart] = useState(false);

  // Fetch cart data with optional request cancellation.
  const fetchCart = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await apiRequest<CartResponse>("/cart", {
        signal,
      });

      if (!signal?.aborted) {
        setCart(response.cart);
        setError("");
      }
    } catch (err) {
      if (signal?.aborted) return;

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your shopping cart.",
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);
  // Load cart once when the component mounts.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void fetchCart(controller.signal);
      }
    });

    return () => {
      controller.abort();
    };
  }, [fetchCart]);

  // Update item quantity.
  const updateQuantity = async (item: CartItem, newQuantity: number) => {
    if (newQuantity < 1 || newQuantity > 100 || updatingItem !== null) {
      return;
    }

    setUpdatingItem(item.id);
    setError("");

    try {
      const response = await apiRequest<CartResponse>(
        `/cart/items/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            quantity: newQuantity,
          }),
        },
      );

      setCart(response.cart);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update cart quantity.",
      );
    } finally {
      setUpdatingItem(null);
    }
  };

  // Remove an individual cart item.
  const removeItem = async (itemId: string) => {
    if (removingItem !== null || updatingItem !== null) return;

    setRemovingItem(itemId);
    setError("");

    try {
      const response = await apiRequest<CartResponse>(
        `/cart/items/${encodeURIComponent(itemId)}`,
        {
          method: "DELETE",
        },
      );

      setCart(response.cart);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove this product.",
      );
    } finally {
      setRemovingItem(null);
    }
  };

  // Clear all cart items after confirmation.
  const clearCart = async () => {
    if (
      !cart ||
      cart.items.length === 0 ||
      clearingCart ||
      updatingItem !== null ||
      removingItem !== null
    ) {
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to remove all products from your cart?",
    );

    if (!confirmed) return;

    setClearingCart(true);
    setError("");

    try {
      const response = await apiRequest<CartResponse>("/cart", {
        method: "DELETE",
      });

      setCart(response.cart);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to clear your cart.",
      );
    } finally {
      setClearingCart(false);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50">
        <LoaderCircle size={40} className="animate-spin text-orange-600" />
        <p className="mt-4 text-sm font-medium text-stone-500">
          Loading your shopping cart...
        </p>
      </main>
    );
  }

  if (error && !cart) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-4 text-center">
        <AlertCircle size={48} className="text-red-500" />

        <h1 className="mt-5 text-2xl font-bold text-stone-900">
          Unable to load cart
        </h1>

        <p className="mt-2 max-w-md text-sm text-stone-500">{error}</p>

        <button
          onClick={() => {
            setError("");
            setLoading(true);
            void fetchCart();
          }}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white hover:bg-orange-700"
        >
          <RefreshCw size={17} />
          Try Again
        </button>
      </main>
    );
  }

  const items = cart?.items ?? [];
  const subtotal = Number(cart?.subtotal ?? 0);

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

            <Link href="/products" className="hover:text-orange-600">
              Products
            </Link>

            <Link href="/orders" className="hover:text-orange-600">
              My Orders
            </Link>

            <Link href="/dashboard" className="hover:text-orange-600">
              My Account
            </Link>
          </nav>

          <div className="flex items-center gap-2 rounded-lg bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">
            <ShoppingCart size={17} />
            My Cart
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="mb-7 flex items-center gap-2 text-sm text-stone-500">
          <Link href="/" className="hover:text-orange-600">
            Home
          </Link>

          <span>/</span>

          <span className="font-semibold text-stone-800">Shopping Cart</span>
        </div>

        {/* Page Heading */}
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-stone-900 sm:text-4xl">
            Shopping Cart
          </h1>

          <p className="mt-2 text-sm text-stone-500">
            Review your selected products before proceeding to checkout.
          </p>
        </div>

        {/* Error Message */}
        {error && cart && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {/* Empty Cart */}
        {items.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white px-5 py-16 text-center shadow-sm">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-orange-50">
              <ShoppingCart size={38} className="text-orange-600" />
            </div>

            <h2 className="mt-6 text-2xl font-bold text-stone-900">
              Your cart is empty
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500">
              You have not added any products yet. Explore our collection of
              hardware, plywood, glass and other building materials.
            </p>

            <Link
              href="/products"
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-7 py-3.5 text-sm font-bold text-white transition hover:bg-orange-700"
            >
              <ShoppingBag size={18} />
              Browse Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">
            {/* Cart Items */}
            <div className="space-y-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-stone-700">
                  {cart?.itemCount ?? items.length}{" "}
                  {items.length === 1 ? "Product" : "Products"} in your cart
                </p>

                <button
                  onClick={clearCart}
                  disabled={
                    clearingCart ||
                    updatingItem !== null ||
                    removingItem !== null
                  }
                  className="inline-flex items-center gap-2 text-sm font-semibold text-red-600 hover:text-red-700 disabled:opacity-50"
                >
                  {clearingCart ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Trash2 size={16} />
                  )}
                  Clear Cart
                </button>
              </div>

              {items.map((item) => {
                const product = item.product;
                const image =
                  product.images?.find((img) => img.isPrimary) ??
                  product.images?.[0];

                const isAreaProduct = product.pricingType === "AREA";
                const quantity = Number(item.quantity);
                const itemSubtotal = Number(item.subtotal);
                const itemStock = Number(product.inventory?.quantity ?? 0);

                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5"
                  >
                    <div className="flex flex-col gap-5 sm:flex-row">
                      {/* Product Image */}
                      <Link
                        href={`/products/${product.slug}`}
                        className="relative flex h-32 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-stone-100 bg-stone-50 sm:h-36 sm:w-36"
                      >
                        {image?.imageUrl ? (
                          <Image
                            src={image.imageUrl}
                            alt={image.altText || product.name}
                            fill
                            sizes="(max-width: 640px) 100vw, 144px"
                            className="object-contain p-3"
                          />
                        ) : (
                          <div className="flex flex-col items-center text-stone-300">
                            <ImageIcon size={35} />
                            <span className="mt-2 text-xs">No image</span>
                          </div>
                        )}
                      </Link>

                      {/* Product Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              href={`/products/${product.slug}`}
                              className="text-lg font-bold text-stone-900 transition hover:text-orange-600"
                            >
                              {product.name}
                            </Link>

                            <p className="mt-1 text-xs text-stone-500">
                              SKU: {product.sku}
                            </p>

                            {product.brand && (
                              <p className="mt-1 text-xs text-stone-500">
                                Brand: {product.brand}
                              </p>
                            )}
                          </div>

                          <button
                            onClick={() => removeItem(item.id)}
                            disabled={
                              removingItem === item.id ||
                              updatingItem !== null ||
                              clearingCart
                            }
                            aria-label={`Remove ${product.name}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          >
                            {removingItem === item.id ? (
                              <LoaderCircle
                                size={18}
                                className="animate-spin"
                              />
                            ) : (
                              <Trash2 size={18} />
                            )}
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
                            {isAreaProduct ? "Area Based" : "Fixed Price"}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              product.isActive && itemStock > 0
                                ? "bg-green-50 text-green-700"
                                : "bg-red-50 text-red-600"
                            }`}
                          >
                            {product.isActive && itemStock > 0
                              ? "In Stock"
                              : "Unavailable"}
                          </span>
                        </div>

                        {/* Area Dimensions */}
                        {isAreaProduct && (
                          <div className="mt-3 rounded-lg bg-stone-50 p-3">
                            <p className="text-xs font-semibold text-stone-600">
                              Dimensions per item
                            </p>

                            <p className="mt-1 text-sm text-stone-800">
                              Width: {Number(item.width).toFixed(2)} in
                              <span className="mx-2 text-stone-300">|</span>
                              Height: {Number(item.height).toFixed(2)} in
                            </p>

                            <p className="mt-1 text-xs text-stone-500">
                              {Number(item.areaPerUnit ?? 0).toFixed(3)} sq. ft.
                              per item × {quantity} ={" "}
                              {Number(item.totalArea ?? 0).toFixed(3)} sq. ft.
                            </p>
                          </div>
                        )}

                        {/* Quantity and Price */}
                        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                          <div>
                            <p className="mb-2 text-xs font-semibold text-stone-500">
                              Quantity
                            </p>

                            <div className="flex items-center rounded-lg border border-stone-300">
                              <button
                                onClick={() =>
                                  updateQuantity(item, quantity - 1)
                                }
                                disabled={
                                  quantity <= 1 ||
                                  updatingItem === item.id ||
                                  removingItem !== null ||
                                  clearingCart
                                }
                                aria-label="Decrease quantity"
                                className="p-2.5 text-stone-600 hover:text-orange-600 disabled:opacity-40"
                              >
                                <Minus size={15} />
                              </button>

                              <span className="min-w-10 text-center text-sm font-bold text-stone-900">
                                {updatingItem === item.id ? (
                                  <LoaderCircle
                                    size={15}
                                    className="mx-auto animate-spin text-orange-600"
                                  />
                                ) : (
                                  quantity
                                )}
                              </span>

                              <button
                                onClick={() =>
                                  updateQuantity(item, quantity + 1)
                                }
                                disabled={
                                  quantity >= 100 ||
                                  updatingItem === item.id ||
                                  removingItem !== null ||
                                  clearingCart
                                }
                                aria-label="Increase quantity"
                                className="p-2.5 text-stone-600 hover:text-orange-600 disabled:opacity-40"
                              >
                                <Plus size={15} />
                              </button>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-xs text-stone-500">
                              {formatPrice(Number(item.unitPrice))} /{" "}
                              {isAreaProduct
                                ? "sq. ft."
                                : unitLabel(product.unit)}
                            </p>

                            <p className="mt-1 text-xl font-extrabold text-orange-600">
                              {formatPrice(itemSubtotal)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              <Link
                href="/products"
                className="inline-flex items-center gap-2 text-sm font-bold text-orange-600 hover:text-orange-700"
              >
                <ArrowLeft size={17} />
                Continue Shopping
              </Link>
            </div>

            {/* Order Summary */}
            <aside className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:sticky lg:top-6">
              <h2 className="text-xl font-extrabold text-stone-900">
                Order Summary
              </h2>

              <div className="mt-6 space-y-4">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-stone-500">Products</span>

                  <span className="font-semibold text-stone-800">
                    {cart?.itemCount ?? items.length}
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-stone-500">Total Quantity</span>

                  <span className="font-semibold text-stone-800">
                    {Number(cart?.totalQuantity ?? 0)}
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-stone-500">Product Subtotal</span>

                  <span className="font-semibold text-stone-800">
                    {formatPrice(subtotal)}
                  </span>
                </div>

                <div className="border-t border-dashed border-stone-200 pt-4">
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-stone-900">
                      Cart Subtotal
                    </span>

                    <span className="text-xl font-extrabold text-orange-600">
                      {formatPrice(subtotal)}
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    GST and delivery charges will be calculated during checkout.
                  </p>
                </div>
              </div>

              <Link
                href="/checkout"
                className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-4 text-sm font-bold text-white transition hover:bg-orange-700"
              >
                Proceed to Checkout
                <ArrowRight size={18} />
              </Link>

              <div className="mt-5 flex items-start gap-3 rounded-xl bg-stone-50 p-4">
                <ShieldCheck size={21} className="shrink-0 text-green-600" />

                <div>
                  <p className="text-xs font-bold text-stone-800">
                    Secure Shopping
                  </p>

                  <p className="mt-1 text-xs leading-5 text-stone-500">
                    Your order and payment information are protected.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-center gap-2 text-xs text-stone-400">
                <Package size={15} />
                Home delivery and store pickup available
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="mt-12 bg-stone-900 py-8 text-center text-sm text-stone-400">
        © {new Date().getFullYear()} BuildMart. All rights reserved.
      </footer>
    </main>
  );
}

export default function CartPage() {
  return (
    <ProtectedRoute allowedRoles={["CUSTOMER"]}>
      <CartContent />
    </ProtectedRoute>
  );
}
