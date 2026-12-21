"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  ShieldCheck,
  Store,
  Truck,
  XCircle,
} from "lucide-react";

import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { apiRequest } from "@/lib/api";

type OrderStatus =
  | "PLACED"
  | "CONFIRMED"
  | "PROCESSING"
  | "PACKED"
  | "SHIPPED"
  | "READY_FOR_PICKUP"
  | "DELIVERED"
  | "COLLECTED"
  | "CANCELLED";

type PaymentStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "REFUNDED"
  | "COD_PENDING"
  | "COD_COLLECTED";

type PaymentMethod = "COD" | "ONLINE";
type FulfillmentType = "HOME_DELIVERY" | "STORE_PICKUP";

type Payment = {
  id: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number | string;
  transactionId?: string | null;
  createdAt: string;
};

type OrderItem = {
  id: string;
  productId?: string | null;
  productName: string;
  sku?: string | null;
  unit: string;
  quantity: number | string;
  width?: number | string | null;
  height?: number | string | null;
  area?: number | string | null;
  unitPrice: number | string;
  totalPrice: number | string;
};

type OrderDetails = {
  id: string;
  orderNumber: string;
  fulfillmentType: FulfillmentType;
  status: OrderStatus;
  deliveryName?: string | null;
  deliveryPhone?: string | null;
  addressLine?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  subtotal: number | string;
  taxAmount: number | string;
  deliveryCharge: number | string;
  totalAmount: number | string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
  payments: Payment[];
};

type OrderDetailsResponse = {
  success?: boolean;
  message?: string;
  data?: OrderDetails;
  order?: OrderDetails;
} & Partial<OrderDetails>;

const formatCurrency = (value: number | string | null | undefined) => {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
};

const formatDate = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatDateTime = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatLabel = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const getOrderSteps = (fulfillmentType: FulfillmentType) => {
  const commonSteps: OrderStatus[] = [
    "PLACED",
    "CONFIRMED",
    "PROCESSING",
    "PACKED",
  ];

  if (fulfillmentType === "STORE_PICKUP") {
    return [...commonSteps, "READY_FOR_PICKUP", "COLLECTED"];
  }

  return [...commonSteps, "SHIPPED", "DELIVERED"];
};

const getPaymentColor = (status: PaymentStatus) => {
  switch (status) {
    case "PAID":
    case "COD_COLLECTED":
      return "bg-green-100 text-green-700";

    case "PENDING":
    case "COD_PENDING":
      return "bg-amber-100 text-amber-700";

    case "FAILED":
      return "bg-red-100 text-red-700";

    case "REFUNDED":
      return "bg-blue-100 text-blue-700";

    default:
      return "bg-gray-100 text-gray-700";
  }
};

const getOrderColor = (status: OrderStatus) => {
  if (status === "CANCELLED") {
    return "bg-red-100 text-red-700";
  }

  if (status === "DELIVERED" || status === "COLLECTED") {
    return "bg-green-100 text-green-700";
  }

  return "bg-orange-100 text-orange-700";
};

function OrderDetailsContent() {
  const params = useParams<{ id: string }>();
  const orderId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const fetchOrder = async () => {
      try {
        const response = await apiRequest<OrderDetailsResponse>(
          `/orders/${orderId}`,
        );

        const orderData =
          response.data ??
          response.order ??
          (response.id ? (response as OrderDetails) : undefined);

        if (!orderData) {
          throw new Error(response.message || "Unable to load order details.");
        }

        if (!cancelled) {
          setOrder(orderData);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setOrder(null);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load order details.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchOrder();

    return () => {
      cancelled = true;
    };
  }, [orderId, refreshKey]);

  const handleRetry = () => {
    setLoading(true);
    setError("");
    setRefreshKey((current) => current + 1);
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <RefreshCw
            size={34}
            className="mx-auto animate-spin text-orange-600"
          />
          <p className="mt-4 text-sm font-medium text-gray-500">
            Loading your order details...
          </p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle size={42} className="mx-auto text-red-500" />

          <h2 className="mt-4 text-xl font-bold text-gray-900">
            Unable to load order
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            {error || "The requested order could not be found."}
          </p>

          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700"
            >
              <RefreshCw size={16} />
              Try Again
            </button>

            <Link
              href="/orders"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              <ArrowLeft size={16} />
              My Orders
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const latestPayment = order.payments?.[0];
  const steps = getOrderSteps(order.fulfillmentType);
  const currentStepIndex = steps.indexOf(order.status);
  const isCancelled = order.status === "CANCELLED";
  const isCompleted =
    order.status === "DELIVERED" || order.status === "COLLECTED";

  const addressParts = [
    order.addressLine,
    order.city,
    order.state,
    order.postalCode,
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-stone-50 pb-12">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Back navigation */}
        <Link
          href="/orders"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-gray-600 transition hover:text-orange-600"
        >
          <ArrowLeft size={17} />
          Back to My Orders
        </Link>

        {/* Page heading */}
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-orange-600">Order Details</p>

            <h1 className="mt-1 break-all text-2xl font-bold text-gray-900 sm:text-3xl">
              {order.orderNumber}
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Placed on {formatDateTime(order.createdAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-4 py-2 text-sm font-semibold ${getOrderColor(order.status)}`}
            >
              {formatLabel(order.status)}
            </span>

            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
            >
              <RefreshCw size={15} />
              Refresh
            </button>
          </div>
        </div>

        {/* Tracking timeline */}
        <section className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-orange-100 p-3 text-orange-600">
              {order.fulfillmentType === "STORE_PICKUP" ? (
                <Store size={22} />
              ) : (
                <Truck size={22} />
              )}
            </div>

            <div>
              <h2 className="text-lg font-bold text-gray-900">
                Order Tracking
              </h2>
              <p className="text-sm text-gray-500">
                {order.fulfillmentType === "STORE_PICKUP"
                  ? "Store pickup progress"
                  : "Home delivery progress"}
              </p>
            </div>
          </div>

          {isCancelled ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-5">
              <div className="flex items-center gap-3">
                <XCircle className="shrink-0 text-red-600" size={26} />
                <div>
                  <h3 className="font-bold text-red-800">
                    This order was cancelled
                  </h3>
                  <p className="mt-1 text-sm text-red-700">
                    The order tracking process has stopped.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <div className="absolute left-4 top-5 bottom-5 w-0.5 bg-gray-200 sm:left-5" />

                <div className="space-y-6">
                  {steps.map((step, index) => {
                    const completed =
                      currentStepIndex >= 0 && index <= currentStepIndex;

                    const current = index === currentStepIndex;

                    return (
                      <div
                        key={step}
                        className="relative flex items-start gap-4"
                      >
                        <div
                          className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 sm:h-10 sm:w-10 ${
                            completed
                              ? "border-green-600 bg-green-600 text-white"
                              : "border-gray-200 bg-white text-gray-400"
                          }`}
                        >
                          {completed ? (
                            <CheckCircle2 size={20} />
                          ) : (
                            <Clock size={18} />
                          )}
                        </div>

                        <div className="flex-1 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              className={`text-sm font-semibold ${
                                completed ? "text-gray-900" : "text-gray-400"
                              }`}
                            >
                              {formatLabel(step)}
                            </h3>

                            {current && !isCompleted && (
                              <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-700">
                                Current Status
                              </span>
                            )}

                            {current && isCompleted && (
                              <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
                                Completed
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs text-gray-500">
                            {completed
                              ? "This stage has been reached."
                              : "Waiting for this stage."}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {currentStepIndex === -1 && (
                <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                  Tracking details are not available for the current order
                  status yet.
                </p>
              )}
            </>
          )}
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left column */}
          <div className="space-y-6 lg:col-span-2">
            {/* Ordered products */}
            <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-5 sm:px-6">
                <Package className="text-orange-600" size={21} />
                <div>
                  <h2 className="font-bold text-gray-900">Ordered Products</h2>
                  <p className="text-xs text-gray-500">
                    {order.items.length} product(s) in this order
                  </p>
                </div>
              </div>

              <div className="divide-y divide-gray-100">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-gray-900">
                        {item.productName}
                      </h3>

                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-500">
                        {item.sku && <span>SKU: {item.sku}</span>}
                        <span>Unit: {item.unit}</span>
                      </div>

                      {item.width != null && item.height != null && (
                        <p className="mt-2 text-xs text-gray-600">
                          Dimensions: {item.width} × {item.height} inches
                        </p>
                      )}

                      {item.area != null && (
                        <p className="mt-1 text-xs text-gray-600">
                          Area: {Number(item.area).toFixed(2)} sq. ft.
                        </p>
                      )}

                      <p className="mt-1 text-xs text-gray-500">
                        Quantity: {item.quantity}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-xs text-gray-500">
                        {formatCurrency(item.unitPrice)} / {item.unit}
                      </p>
                      <p className="mt-1 font-bold text-gray-900">
                        {formatCurrency(item.totalPrice)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Delivery / pickup information */}
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <div className="rounded-xl bg-orange-100 p-3 text-orange-600">
                  {order.fulfillmentType === "STORE_PICKUP" ? (
                    <Store size={21} />
                  ) : (
                    <MapPin size={21} />
                  )}
                </div>

                <div>
                  <h2 className="font-bold text-gray-900">
                    {order.fulfillmentType === "STORE_PICKUP"
                      ? "Store Pickup"
                      : "Delivery Address"}
                  </h2>
                  <p className="text-xs text-gray-500">
                    {order.fulfillmentType === "STORE_PICKUP"
                      ? "Your selected fulfillment method"
                      : "Address saved with this order"}
                  </p>
                </div>
              </div>

              {order.fulfillmentType === "STORE_PICKUP" ? (
                <div className="rounded-xl bg-stone-50 p-4">
                  <p className="font-semibold text-gray-800">Store Pickup</p>
                  <p className="mt-1 text-sm text-gray-500">
                    Please collect your order when its status becomes Ready For
                    Pickup.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 text-sm">
                  <p className="font-semibold text-gray-900">
                    {order.deliveryName || "Customer"}
                  </p>

                  {order.deliveryPhone && (
                    <p className="flex items-center gap-2 text-gray-600">
                      <Phone size={15} />
                      {order.deliveryPhone}
                    </p>
                  )}

                  <p className="leading-relaxed text-gray-600">
                    {addressParts.length > 0
                      ? addressParts.join(", ")
                      : "Delivery address not available."}
                  </p>
                </div>
              )}
            </section>

            {/* Order notes */}
            {order.notes && (
              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-3 flex items-center gap-3">
                  <FileText className="text-orange-600" size={20} />
                  <h2 className="font-bold text-gray-900">Order Notes</h2>
                </div>

                <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-600">
                  {order.notes}
                </p>
              </section>
            )}
          </div>

          {/* Right column */}
          <div className="space-y-6">
            {/* Price summary */}
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-5 font-bold text-gray-900">Price Summary</h2>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-3 text-gray-600">
                  <span>Subtotal</span>
                  <span className="font-medium text-gray-900">
                    {formatCurrency(order.subtotal)}
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-gray-600">
                  <span>GST</span>
                  <span className="font-medium text-gray-900">
                    {formatCurrency(order.taxAmount)}
                  </span>
                </div>

                <div className="flex justify-between gap-3 text-gray-600">
                  <span>Delivery Charge</span>
                  <span className="font-medium text-gray-900">
                    {Number(order.deliveryCharge) === 0
                      ? "Free"
                      : formatCurrency(order.deliveryCharge)}
                  </span>
                </div>

                <div className="border-t border-dashed border-gray-200 pt-4">
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-gray-900">
                      Total Amount
                    </span>
                    <span className="text-lg font-bold text-orange-600">
                      {formatCurrency(order.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Payment information */}
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <CreditCard className="text-orange-600" size={21} />
                <h2 className="font-bold text-gray-900">Payment Information</h2>
              </div>

              {latestPayment ? (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs text-gray-500">Payment Status</p>
                    <span
                      className={`mt-2 inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${getPaymentColor(latestPayment.status)}`}
                    >
                      {formatLabel(latestPayment.status)}
                    </span>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Payment Method</p>
                    <p className="mt-1 text-sm font-semibold text-gray-900">
                      {latestPayment.method === "ONLINE"
                        ? "Online Payment"
                        : "Cash on Delivery"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Payment Amount</p>
                    <p className="mt-1 text-sm font-semibold text-gray-900">
                      {formatCurrency(latestPayment.amount)}
                    </p>
                  </div>

                  {latestPayment.transactionId && (
                    <div>
                      <p className="text-xs text-gray-500">Transaction ID</p>
                      <p className="mt-1 break-all text-xs font-medium text-gray-800">
                        {latestPayment.transactionId}
                      </p>
                    </div>
                  )}

                  <div>
                    <p className="text-xs text-gray-500">Payment Date</p>
                    <p className="mt-1 text-sm text-gray-800">
                      {formatDateTime(latestPayment.createdAt)}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-500">
                  Payment information is not available.
                </p>
              )}

              {latestPayment?.status === "PAID" && (
                <div className="mt-5 flex items-center gap-2 rounded-xl bg-green-50 p-3 text-xs font-medium text-green-700">
                  <ShieldCheck size={18} />
                  Payment successfully received.
                </div>
              )}
            </section>

            {/* Order information */}
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <CalendarDays className="text-orange-600" size={20} />
                <h2 className="font-bold text-gray-900">Order Information</h2>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs text-gray-500">Order Number</p>
                  <p className="mt-1 break-all font-semibold text-gray-800">
                    {order.orderNumber}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Order Date</p>
                  <p className="mt-1 font-medium text-gray-800">
                    {formatDate(order.createdAt)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Last Updated</p>
                  <p className="mt-1 font-medium text-gray-800">
                    {formatDateTime(order.updatedAt)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Fulfillment</p>
                  <p className="mt-1 font-medium text-gray-800">
                    {formatLabel(order.fulfillmentType)}
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Bottom navigation */}
        <div className="mt-8 flex flex-col justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-bold text-gray-900">
              Need to check another order?
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Visit your order history to see all your purchases.
            </p>
          </div>

          <Link
            href="/orders"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            <ArrowLeft size={16} />
            Back to My Orders
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function OrderDetailsPage() {
  return (
    <ProtectedRoute allowedRoles={["CUSTOMER"]}>
      <OrderDetailsContent />
    </ProtectedRoute>
  );
}
