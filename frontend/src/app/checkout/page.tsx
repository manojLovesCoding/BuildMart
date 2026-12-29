"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ShoppingBag,
  ArrowLeft,
  MapPin,
  Truck,
  Store,
  CreditCard,
  Package,
  LoaderCircle,
  AlertCircle,
  ShieldCheck,
  CheckCircle2,
  ShoppingCart,
} from "lucide-react";
import { toast } from "react-toastify";

import { apiRequest } from "@/lib/api";
import ProtectedRoute from "@/components/auth/ProtectedRoute";

type FulfillmentType = "HOME_DELIVERY" | "STORE_PICKUP";
type PaymentMethod = "COD" | "ONLINE";

interface CartProduct {
  id: string;
  name: string;
  sku: string;
  pricingType: "FIXED" | "AREA";
  unit: string;
  price: string | number;
  images: {
    id: string;
    imageUrl: string;
    isPrimary: boolean;
  }[];
}

interface CartItem {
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
}

interface Cart {
  id: string;
  items: CartItem[];
  itemCount: number;
  totalQuantity: number;
  subtotal: number;
}

interface CartResponse {
  success: boolean;
  message: string;
  cart: Cart;
}

interface Address {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

interface AddressResponse {
  success: boolean;
  message?: string;
  addresses?: Address[];
  address?: Address;
}

interface CheckoutSettings {
  gstRate: number;
  deliveryCharge: number;
  allowHomeDelivery: boolean;
  allowStorePickup: boolean;
  isStoreOpen: boolean;
}

interface CheckoutSettingsResponse {
  success: boolean;
  settings: CheckoutSettings;
}

interface CheckoutResponse {
  success: boolean;
  message: string;
  order: {
    id: string;
    orderNumber: string;
    totalAmount: string | number;
    status: string;
    payments: {
      id: string;
      method: PaymentMethod;
      status: string;
    }[];
  };
}

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpayResponse) => void | Promise<void>;
  modal: {
    ondismiss: () => void;
  };
  prefill?: {
    name?: string;
    contact?: string;
  };
  theme: {
    color: string;
  };
}

interface RazorpayInstance {
  open: () => void;
}

interface RazorpayConstructor {
  new (options: RazorpayOptions): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

interface OnlineCheckoutResponse extends CheckoutResponse {
  razorpay: {
    keyId: string;
    orderId: string;
    amount: number;
    currency: string;
  };
}

interface VerifyPaymentResponse {
  success: boolean;
  message: string;
  order: {
    id: string;
    orderNumber: string;
  };
}

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const formatCurrency = (amount: number) => INR_FORMATTER.format(amount);

const roundMoney = (amount: number) =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

// Share one Razorpay script-loading promise across checkout attempts.
let razorpayScriptPromise: Promise<boolean> | null = null;

const loadRazorpayScript = (): Promise<boolean> => {
  if (typeof window === "undefined") {
    return Promise.resolve(false);
  }

  if (window.Razorpay) {
    return Promise.resolve(true);
  }

  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const scriptUrl = "https://checkout.razorpay.com/v1/checkout.js";

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${scriptUrl}"]`,
    );

    const script = existingScript ?? document.createElement("script");

    const handleLoad = () => {
      const loaded = Boolean(window.Razorpay);

      if (!loaded) {
        razorpayScriptPromise = null;
      }

      resolve(loaded);
    };

    const handleError = () => {
      razorpayScriptPromise = null;

      if (!existingScript) {
        script.remove();
      }

      resolve(false);
    };

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });

    if (!existingScript) {
      script.src = scriptUrl;
      script.async = true;
      document.body.appendChild(script);
    }
  });

  return razorpayScriptPromise;
};

function CheckoutContent() {
  const router = useRouter();

  const submittingRef = useRef(false);

  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [settings, setSettings] = useState<CheckoutSettings | null>(null);

  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [fulfillmentType, setFulfillmentType] =
    useState<FulfillmentType>("HOME_DELIVERY");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("COD");

  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Load checkout data and cancel requests when the page unmounts.
  useEffect(() => {
    const controller = new AbortController();

    const loadCheckoutData = async () => {
      try {
        const [cartResponse, addressResponse, settingsResponse] =
          await Promise.all([
            apiRequest<CartResponse>("/cart", {
              signal: controller.signal,
            }),
            apiRequest<AddressResponse>("/addresses", {
              signal: controller.signal,
            }),
            apiRequest<CheckoutSettingsResponse>("/checkout/settings", {
              signal: controller.signal,
            }),
          ]);

        if (controller.signal.aborted) return;

        if (!settingsResponse.success || !settingsResponse.settings) {
          throw new Error("Unable to load store checkout settings.");
        }

        const checkoutSettings = settingsResponse.settings;

        setCart(cartResponse.cart);
        setSettings(checkoutSettings);

        const savedAddresses = addressResponse.addresses || [];

        setAddresses(savedAddresses);

        const defaultAddress = savedAddresses.find(
          (address) => address.isDefault,
        );

        setSelectedAddressId(defaultAddress?.id || savedAddresses[0]?.id || "");

        if (checkoutSettings.allowHomeDelivery) {
          setFulfillmentType("HOME_DELIVERY");
        } else if (checkoutSettings.allowStorePickup) {
          setFulfillmentType("STORE_PICKUP");
        }
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load checkout information.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadCheckoutData();

    return () => {
      controller.abort();
    };
  }, []);

  const subtotal = Number(cart?.subtotal ?? 0);

  const taxAmount = roundMoney(subtotal * ((settings?.gstRate ?? 0) / 100));

  const deliveryCharge =
    fulfillmentType === "HOME_DELIVERY"
      ? Number(settings?.deliveryCharge ?? 0)
      : 0;

  const totalAmount = roundMoney(subtotal + taxAmount + deliveryCharge);

  const selectedAddress = addresses.find(
    (address) => address.id === selectedAddressId,
  );

  const storeClosed = settings !== null && !settings.isStoreOpen;

  const fulfillmentUnavailable =
    settings !== null &&
    !settings.allowHomeDelivery &&
    !settings.allowStorePickup;

  const canPlaceOrder =
    settings !== null &&
    settings.isStoreOpen &&
    !fulfillmentUnavailable &&
    (fulfillmentType === "HOME_DELIVERY"
      ? settings.allowHomeDelivery
      : settings.allowStorePickup);

  const handlePlaceOrder = async () => {
    if (submittingRef.current) return;

    if (!cart || cart.items.length === 0) {
      toast.error("Your cart is empty.");
      router.push("/cart");
      return;
    }

    if (!settings) {
      toast.error("Checkout settings are unavailable. Please refresh.");
      return;
    }

    if (!settings.isStoreOpen) {
      toast.error("The store is currently closed. Orders cannot be placed.");
      return;
    }

    if (
      (fulfillmentType === "HOME_DELIVERY" && !settings.allowHomeDelivery) ||
      (fulfillmentType === "STORE_PICKUP" && !settings.allowStorePickup)
    ) {
      toast.error("The selected fulfillment method is currently unavailable.");
      return;
    }

    if (fulfillmentType === "HOME_DELIVERY" && !selectedAddressId) {
      toast.error("Please select a delivery address.");
      return;
    }

    if (notes.length > 500) {
      toast.error("Order notes cannot exceed 500 characters.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    try {
      const payload: {
        fulfillmentType: FulfillmentType;
        paymentMethod: PaymentMethod;
        addressId?: string;
        notes?: string;
      } = {
        fulfillmentType,
        paymentMethod,
        notes: notes.trim(),
      };

      if (fulfillmentType === "HOME_DELIVERY") {
        payload.addressId = selectedAddressId;
      }

      // Cash on Delivery checkout.
      if (paymentMethod === "COD") {
        const response = await apiRequest<CheckoutResponse>("/checkout", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        toast.success(
          `Order ${response.order.orderNumber} placed successfully!`,
        );

        router.push("/orders");
        return;
      }

      // Load Razorpay Checkout.
      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error(
          "Unable to load Razorpay. Please check your internet connection.",
        );
      }

      // Create the order and Razorpay payment order on the backend.
      const response = await apiRequest<OnlineCheckoutResponse>("/checkout", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (!response.razorpay?.orderId || !response.razorpay.keyId) {
        throw new Error("Unable to initialize online payment.");
      }

      const razorpayOptions: RazorpayOptions = {
        key: response.razorpay.keyId,
        amount: response.razorpay.amount,
        currency: response.razorpay.currency,
        name: "BuildMart",
        description: `Payment for order ${response.order.orderNumber}`,
        order_id: response.razorpay.orderId,

        handler: async (paymentResponse) => {
          try {
            const verification = await apiRequest<VerifyPaymentResponse>(
              "/checkout/verify-payment",
              {
                method: "POST",
                body: JSON.stringify(paymentResponse),
              },
            );

            if (!verification.success) {
              throw new Error(
                verification.message || "Payment verification failed.",
              );
            }

            toast.success("Payment successful! Your order is confirmed.");

            router.push("/orders");
          } catch (verificationError) {
            const message =
              verificationError instanceof Error
                ? verificationError.message
                : "Payment verification failed.";

            setError(message);
            toast.error(message);
          } finally {
            submittingRef.current = false;
            setSubmitting(false);
          }
        },

        modal: {
          ondismiss: () => {
            submittingRef.current = false;
            setSubmitting(false);

            toast.info("Payment was not completed. You can retry checkout.");
          },
        },

        prefill: selectedAddress
          ? {
              name: selectedAddress.fullName,
              contact: selectedAddress.phone,
            }
          : undefined,

        theme: {
          color: "#ea580c",
        },
      };

      const razorpay = new window.Razorpay(razorpayOptions);

      razorpay.open();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to place your order.";

      setError(message);
      toast.error(message);

      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50">
        <LoaderCircle size={40} className="animate-spin text-orange-600" />

        <p className="mt-4 text-sm font-medium text-stone-500">
          Preparing your checkout...
        </p>
      </main>
    );
  }

  if (error && (!cart || !settings)) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-4 text-center">
        <AlertCircle size={45} className="text-red-500" />

        <h1 className="mt-5 text-2xl font-bold text-stone-900">
          Unable to load checkout
        </h1>

        <p className="mt-2 max-w-md text-sm text-stone-500">{error}</p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white hover:bg-orange-700"
        >
          Try Again
        </button>

        <Link
          href="/cart"
          className="mt-4 text-sm font-semibold text-orange-600 hover:text-orange-700"
        >
          Return to Cart
        </Link>
      </main>
    );
  }

  const items = cart?.items ?? [];

  if (items.length === 0) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-4 text-center">
        <ShoppingCart size={48} className="text-orange-600" />

        <h1 className="mt-5 text-2xl font-bold text-stone-900">
          Your cart is empty
        </h1>

        <p className="mt-2 text-sm text-stone-500">
          Add products before proceeding to checkout.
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

          <div className="flex items-center gap-2 rounded-lg bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">
            <ShieldCheck size={17} />
            Secure Checkout
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="mb-7 flex items-center gap-2 text-sm text-stone-500">
          <Link href="/" className="hover:text-orange-600">
            Home
          </Link>

          <span>/</span>

          <Link href="/cart" className="hover:text-orange-600">
            Cart
          </Link>

          <span>/</span>

          <span className="font-semibold text-stone-800">Checkout</span>
        </div>

        {/* Heading */}
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-stone-900 sm:text-4xl">
            Checkout
          </h1>

          <p className="mt-2 text-sm text-stone-500">
            Select your fulfillment and payment preferences to place your order.
          </p>
        </div>

        {storeClosed && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          >
            <AlertCircle size={20} className="mt-0.5 shrink-0" />

            <div>
              <p className="font-bold">Store currently closed</p>
              <p className="mt-1">
                The store is not accepting orders at the moment. Please try
                again later.
              </p>
            </div>
          </div>
        )}

        {fulfillmentUnavailable && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          >
            <AlertCircle size={20} className="mt-0.5 shrink-0" />

            <p>
              No fulfillment methods are currently available. Please contact the
              store for assistance.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">
          {/* Checkout Form */}
          <div className="space-y-7 lg:col-span-2">
            {/* Fulfillment */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="flex items-center gap-3 text-xl font-bold text-stone-900">
                <Package className="text-orange-600" size={22} />
                Fulfillment Method
              </h2>

              <p className="mt-2 text-sm text-stone-500">
                Choose how you would like to receive your order.
              </p>

              <div
                className={`mt-5 grid gap-4 ${
                  settings?.allowHomeDelivery && settings.allowStorePickup
                    ? "sm:grid-cols-2"
                    : "sm:grid-cols-1"
                }`}
              >
                {settings?.allowHomeDelivery && (
                  <button
                    type="button"
                    onClick={() => setFulfillmentType("HOME_DELIVERY")}
                    aria-pressed={fulfillmentType === "HOME_DELIVERY"}
                    className={`rounded-xl border-2 p-4 text-left transition ${
                      fulfillmentType === "HOME_DELIVERY"
                        ? "border-orange-600 bg-orange-50"
                        : "border-stone-200 hover:border-orange-200"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Truck size={25} className="text-orange-600" />

                      {fulfillmentType === "HOME_DELIVERY" && (
                        <CheckCircle2 size={20} className="text-orange-600" />
                      )}
                    </div>

                    <p className="mt-4 font-bold text-stone-900">
                      Home Delivery
                    </p>

                    <p className="mt-1 text-sm text-stone-500">
                      Delivered to your saved address.
                    </p>

                    <p className="mt-3 text-sm font-bold text-orange-600">
                      {Number(settings.deliveryCharge) === 0
                        ? "Free delivery"
                        : `${formatCurrency(Number(settings.deliveryCharge))} delivery charge`}
                    </p>
                  </button>
                )}

                {settings?.allowStorePickup && (
                  <button
                    type="button"
                    onClick={() => setFulfillmentType("STORE_PICKUP")}
                    aria-pressed={fulfillmentType === "STORE_PICKUP"}
                    className={`rounded-xl border-2 p-4 text-left transition ${
                      fulfillmentType === "STORE_PICKUP"
                        ? "border-orange-600 bg-orange-50"
                        : "border-stone-200 hover:border-orange-200"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Store size={25} className="text-orange-600" />

                      {fulfillmentType === "STORE_PICKUP" && (
                        <CheckCircle2 size={20} className="text-orange-600" />
                      )}
                    </div>

                    <p className="mt-4 font-bold text-stone-900">
                      Store Pickup
                    </p>

                    <p className="mt-1 text-sm text-stone-500">
                      Collect your order from the store.
                    </p>

                    <p className="mt-3 text-sm font-bold text-green-600">
                      Free pickup
                    </p>
                  </button>
                )}
              </div>
            </section>

            {/* Delivery Address */}
            {fulfillmentType === "HOME_DELIVERY" &&
              settings?.allowHomeDelivery && (
                <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="flex items-center gap-3 text-xl font-bold text-stone-900">
                      <MapPin className="text-orange-600" size={22} />
                      Delivery Address
                    </h2>

                    <Link
                      href="/addresses"
                      className="text-sm font-bold text-orange-600 hover:text-orange-700"
                    >
                      Manage Addresses
                    </Link>
                  </div>

                  <p className="mt-2 text-sm text-stone-500">
                    Select the address where you want your order delivered.
                  </p>

                  {addresses.length === 0 ? (
                    <div className="mt-5 rounded-xl border border-dashed border-stone-300 p-6 text-center">
                      <MapPin size={30} className="mx-auto text-stone-400" />

                      <p className="mt-3 font-semibold text-stone-800">
                        No saved addresses
                      </p>

                      <p className="mt-1 text-sm text-stone-500">
                        Add a delivery address before placing your order.
                      </p>

                      <Link
                        href="/addresses"
                        className="mt-4 inline-flex rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white hover:bg-orange-700"
                      >
                        Add Address
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-5 space-y-3">
                      {addresses.map((address) => (
                        <button
                          type="button"
                          key={address.id}
                          onClick={() => setSelectedAddressId(address.id)}
                          aria-pressed={selectedAddressId === address.id}
                          className={`w-full rounded-xl border-2 p-4 text-left transition ${
                            selectedAddressId === address.id
                              ? "border-orange-600 bg-orange-50"
                              : "border-stone-200 hover:border-orange-200"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="mt-1">
                              <div
                                className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                                  selectedAddressId === address.id
                                    ? "border-orange-600"
                                    : "border-stone-300"
                                }`}
                              >
                                {selectedAddressId === address.id && (
                                  <div className="h-2.5 w-2.5 rounded-full bg-orange-600" />
                                )}
                              </div>
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-bold text-stone-900">
                                  {address.fullName}
                                </p>

                                {address.isDefault && (
                                  <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
                                    Default
                                  </span>
                                )}
                              </div>

                              <p className="mt-2 text-sm leading-6 text-stone-600">
                                {address.addressLine}
                                <br />
                                {address.city}, {address.state} -{" "}
                                {address.postalCode}
                                <br />
                                {address.country}
                              </p>

                              <p className="mt-2 text-sm text-stone-500">
                                Phone: {address.phone}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

            {/* Store Pickup Information */}
            {fulfillmentType === "STORE_PICKUP" &&
              settings?.allowStorePickup && (
                <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                  <h2 className="flex items-center gap-3 text-xl font-bold text-stone-900">
                    <Store size={22} className="text-orange-600" />
                    Store Pickup
                  </h2>

                  <div className="mt-4 rounded-xl bg-stone-50 p-4">
                    <p className="font-semibold text-stone-900">
                      Collect your order from the store
                    </p>

                    <p className="mt-2 text-sm leading-6 text-stone-500">
                      Your order will be prepared for collection. You can track
                      its status from your My Orders page.
                    </p>

                    <p className="mt-3 text-sm font-bold text-green-600">
                      No delivery charge
                    </p>
                  </div>
                </section>
              )}

            {/* Payment Method */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="flex items-center gap-3 text-xl font-bold text-stone-900">
                <CreditCard size={22} className="text-orange-600" />
                Payment Method
              </h2>

              <p className="mt-2 text-sm text-stone-500">
                Choose how you want to pay for your order.
              </p>

              <div className="mt-5 space-y-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("COD")}
                  aria-pressed={paymentMethod === "COD"}
                  className={`flex w-full items-center gap-4 rounded-xl border-2 p-4 text-left transition ${
                    paymentMethod === "COD"
                      ? "border-orange-600 bg-orange-50"
                      : "border-stone-200 hover:border-orange-200"
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-600">
                    <ShoppingBag size={22} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-stone-900">Cash on Delivery</p>

                    <p className="mt-1 text-sm text-stone-500">
                      Pay when you receive or collect your order.
                    </p>
                  </div>

                  {paymentMethod === "COD" && (
                    <CheckCircle2
                      size={21}
                      className="shrink-0 text-orange-600"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("ONLINE")}
                  aria-pressed={paymentMethod === "ONLINE"}
                  className={`flex w-full items-center gap-4 rounded-xl border-2 p-4 text-left transition ${
                    paymentMethod === "ONLINE"
                      ? "border-orange-600 bg-orange-50"
                      : "border-stone-200 hover:border-orange-200"
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <CreditCard size={22} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-stone-900">Online Payment</p>

                    <p className="mt-1 text-sm text-stone-500">
                      Pay securely using Razorpay, UPI, cards or net banking.
                    </p>
                  </div>

                  {paymentMethod === "ONLINE" && (
                    <CheckCircle2
                      size={21}
                      className="shrink-0 text-orange-600"
                    />
                  )}
                </button>
              </div>

              {paymentMethod === "ONLINE" && (
                <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-800">
                  You will be redirected to the secure Razorpay payment window
                  to complete your payment.
                </div>
              )}
            </section>

            {/* Notes */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-bold text-stone-900">Order Notes</h2>

              <p className="mt-1 text-sm text-stone-500">
                Add any special instructions (optional).
              </p>

              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={500}
                rows={4}
                placeholder="Enter any special instructions for your order..."
                className="mt-4 w-full resize-y rounded-xl border border-stone-300 px-4 py-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />

              <p className="mt-2 text-right text-xs text-stone-400">
                {notes.length}/500 characters
              </p>
            </section>

            <Link
              href="/cart"
              className="inline-flex items-center gap-2 text-sm font-bold text-orange-600 hover:text-orange-700"
            >
              <ArrowLeft size={17} />
              Return to Cart
            </Link>
          </div>

          {/* Order Summary */}
          <aside className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:sticky lg:top-6">
            <h2 className="text-xl font-extrabold text-stone-900">
              Order Summary
            </h2>

            <p className="mt-2 text-sm text-stone-500">
              {cart?.itemCount ?? items.length} products in your order
            </p>

            <div className="mt-5 max-h-80 space-y-4 overflow-y-auto">
              {items.map((item) => {
                const image =
                  item.product.images?.find((img) => img.isPrimary) ??
                  item.product.images?.[0];

                return (
                  <div key={item.id} className="flex items-start gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                      {image?.imageUrl ? (
                        <Image
                          src={image.imageUrl}
                          alt={item.product.name}
                          width={56}
                          height={56}
                          sizes="56px"
                          className="h-full w-full object-contain p-1"
                        />
                      ) : (
                        <Package size={22} className="text-stone-300" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold text-stone-800">
                        {item.product.name}
                      </p>

                      <p className="mt-1 text-xs text-stone-500">
                        Quantity: {Number(item.quantity)}
                      </p>

                      {item.product.pricingType === "AREA" && (
                        <p className="mt-1 text-xs text-stone-500">
                          {Number(item.totalArea ?? 0).toFixed(3)} sq. ft.
                        </p>
                      )}

                      <p className="mt-1 text-sm font-bold text-stone-900">
                        {formatCurrency(Number(item.subtotal))}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 space-y-4 border-t border-dashed border-stone-200 pt-5">
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-stone-500">Product Subtotal</span>

                <span className="font-semibold text-stone-800">
                  {formatCurrency(subtotal)}
                </span>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="text-stone-500">
                  GST ({Number(settings?.gstRate ?? 0)}%)
                </span>

                <span className="font-semibold text-stone-800">
                  {formatCurrency(taxAmount)}
                </span>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="text-stone-500">Delivery Charge</span>

                <span className="font-semibold text-stone-800">
                  {deliveryCharge === 0
                    ? "Free"
                    : formatCurrency(deliveryCharge)}
                </span>
              </div>

              <div className="border-t border-stone-200 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-bold text-stone-900">Grand Total</span>

                  <span className="text-2xl font-extrabold text-orange-600">
                    {formatCurrency(totalAmount)}
                  </span>
                </div>
              </div>
            </div>

            {fulfillmentType === "HOME_DELIVERY" && selectedAddress && (
              <div className="mt-5 rounded-xl bg-stone-50 p-4">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-stone-500">
                  <MapPin size={15} />
                  Delivering To
                </p>

                <p className="mt-2 text-sm font-bold text-stone-900">
                  {selectedAddress.fullName}
                </p>

                <p className="mt-1 text-xs leading-5 text-stone-500">
                  {selectedAddress.addressLine}, {selectedAddress.city},{" "}
                  {selectedAddress.state} - {selectedAddress.postalCode}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handlePlaceOrder()}
              disabled={
                submitting ||
                !canPlaceOrder ||
                (fulfillmentType === "HOME_DELIVERY" && !selectedAddressId)
              }
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-4 text-sm font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <LoaderCircle size={19} className="animate-spin" />
                  Placing Order...
                </>
              ) : storeClosed ? (
                <>
                  Store Closed
                  <AlertCircle size={18} />
                </>
              ) : (
                <>
                  Place Order
                  <ShoppingBag size={18} />
                </>
              )}
            </button>

            <div className="mt-5 flex items-start gap-3 rounded-xl bg-green-50 p-4">
              <ShieldCheck size={21} className="shrink-0 text-green-600" />

              <div>
                <p className="text-xs font-bold text-stone-800">
                  Secure Checkout
                </p>

                <p className="mt-1 text-xs leading-5 text-stone-500">
                  Your order information is securely processed. Product prices
                  and stock are verified by our server.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-12 bg-stone-900 py-8 text-center text-sm text-stone-400">
        © {new Date().getFullYear()} BuildMart. All rights reserved.
      </footer>
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <ProtectedRoute allowedRoles={["CUSTOMER"]}>
      <CheckoutContent />
    </ProtectedRoute>
  );
}
