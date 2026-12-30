"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Package,
  UserRound,
  MapPin,
  CreditCard,
  RefreshCw,
  Truck,
  Store,
  Clock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { toast } from "react-toastify";
import { apiRequest } from "@/lib/api";

type Payment = {
  id: string;
  method: string;
  status: string;
  amount: number | string;
  transactionId?: string | null;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  gatewayRefundId?: string | null;
  createdAt: string;
  updatedAt: string;
};

type Product = {
  id: string;
  name: string;
  sku: string;
  slug: string;
} | null;

type OrderItem = {
  id: string;
  productId: string | null;
  productName: string;
  sku: string;
  unit: string;
  quantity: number | string;
  width: number | string | null;
  height: number | string | null;
  area: number | string | null;
  unitPrice: number | string;
  totalPrice: number | string;
  product: Product;
};

type Address = {
  id: string;
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
} | null;

type EmployeeOrder = {
  id: string;
  orderNumber: string;
  userId: string;
  fulfillmentType: string;
  status: string;
  deliveryName: string;
  deliveryPhone: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  subtotal: number | string;
  taxAmount: number | string;
  deliveryCharge: number | string;
  totalAmount: number | string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
  };
  address: Address;
  items: OrderItem[];
  payments: Payment[];
};

type OrderResponse = {
  success: boolean;
  order: EmployeeOrder;
};

type UpdateStatusResponse = {
  success: boolean;
  message: string;
  order: {
    id: string;
    status: string;
    updatedAt: string;
  };
};

const STATUS_TRANSITIONS: Record<string, string[]> = {
  PLACED: ["CONFIRMED"],
  CONFIRMED: ["PROCESSING"],
  PROCESSING: ["PACKED"],
  PACKED: ["SHIPPED", "READY_FOR_PICKUP"],
  SHIPPED: ["DELIVERED"],
  READY_FOR_PICKUP: ["COLLECTED"],
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const formatCurrency = (value: number | string) => {
  const amount = Number(value);

  return Number.isFinite(amount) ? currencyFormatter.format(amount) : "—";
};

const formatDate = (value: string) => {
  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
};

const formatStatus = (status: string) => {
  return status.replaceAll("_", " ");
};

const getStatusStyle = (status: string) => {
  switch (status) {
    case "PLACED":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "CONFIRMED":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "PROCESSING":
      return "bg-yellow-50 text-yellow-700 border-yellow-200";
    case "PACKED":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "SHIPPED":
      return "bg-cyan-50 text-cyan-700 border-cyan-200";
    case "READY_FOR_PICKUP":
      return "bg-orange-50 text-orange-700 border-orange-200";
    case "DELIVERED":
    case "COLLECTED":
      return "bg-green-50 text-green-700 border-green-200";
    case "CANCELLED":
      return "bg-red-50 text-red-700 border-red-200";
    default:
      return "bg-gray-50 text-gray-700 border-gray-200";
  }
};

const getPaymentStyle = (status: string) => {
  switch (status) {
    case "PAID":
    case "COD_COLLECTED":
    case "REFUNDED":
      return "bg-green-50 text-green-700 border-green-200";
    case "PENDING":
    case "COD_PENDING":
    case "REFUND_PENDING":
      return "bg-yellow-50 text-yellow-700 border-yellow-200";
    case "FAILED":
    case "CANCELLED":
      return "bg-red-50 text-red-700 border-red-200";
    default:
      return "bg-gray-50 text-gray-700 border-gray-200";
  }
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getStatusStyle(status)}`}
    >
      {formatStatus(status)}
    </span>
  );
}

function PaymentBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getPaymentStyle(status)}`}
    >
      {formatStatus(status)}
    </span>
  );
}

function SectionCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
        <span className="text-orange-600">{icon}</span>
        <h2 className="font-semibold text-gray-900">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="break-words text-sm font-medium text-gray-900 sm:text-right">
        {value || "—"}
      </span>
    </div>
  );
}

export default function EmployeeOrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;

  const [order, setOrder] = useState<EmployeeOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState("");
  const [error, setError] = useState("");

  const requestControllerRef = useRef<AbortController | null>(null);
  const statusUpdatingRef = useRef(false);

  const fetchOrderData = useCallback(
    async (signal?: AbortSignal): Promise<OrderResponse> => {
      return apiRequest<OrderResponse>(`/employee/orders/${orderId}`, {
        signal,
      });
    },
    [orderId],
  );

  useEffect(() => {
    const controller = new AbortController();

    requestControllerRef.current?.abort();
    requestControllerRef.current = controller;

    const loadOrder = async () => {
      try {
        const response = await fetchOrderData(controller.signal);

        if (controller.signal.aborted) return;

        setOrder(response.order);
        setSelectedStatus(STATUS_TRANSITIONS[response.order.status]?.[0] ?? "");
        setError("");
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Failed to load order details.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    const request = Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadOrder();
      }
    });

    return () => {
      controller.abort();

      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
      }

      void request;
    };
  }, [fetchOrderData]);

  const handleRefresh = async () => {
    if (refreshing) return;

    requestControllerRef.current?.abort();

    const controller = new AbortController();
    requestControllerRef.current = controller;

    setRefreshing(true);

    try {
      const response = await fetchOrderData(controller.signal);

      if (controller.signal.aborted) return;

      setOrder(response.order);
      setSelectedStatus(STATUS_TRANSITIONS[response.order.status]?.[0] ?? "");
      setError("");

      toast.success("Order details refreshed.");
    } catch (err) {
      if (controller.signal.aborted) return;

      toast.error(
        err instanceof Error ? err.message : "Failed to refresh order.",
      );
    } finally {
      if (!controller.signal.aborted) {
        setRefreshing(false);
      }

      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
      }
    }
  };

  const handleStatusUpdate = async () => {
    if (statusUpdatingRef.current) return;

    if (!order || !selectedStatus) {
      toast.error("Please select a valid next status.");
      return;
    }

    const allowedStatuses = STATUS_TRANSITIONS[order.status] ?? [];

    if (!allowedStatuses.includes(selectedStatus)) {
      toast.error("Invalid order status transition.");
      return;
    }

    statusUpdatingRef.current = true;
    setUpdatingStatus(true);

    try {
      const response = await apiRequest<UpdateStatusResponse>(
        `/employee/orders/${order.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: selectedStatus,
          }),
        },
      );

      setOrder((current) =>
        current && current.id === response.order.id
          ? {
              ...current,
              status: response.order.status,
              updatedAt: response.order.updatedAt,
            }
          : current,
      );

      setSelectedStatus(STATUS_TRANSITIONS[response.order.status]?.[0] ?? "");

      toast.success(response.message);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update order status.",
      );
    } finally {
      statusUpdatingRef.current = false;
      setUpdatingStatus(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto mb-3 h-8 w-8 animate-spin text-orange-600" />
          <p className="text-sm text-gray-500">Loading order details...</p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="space-y-5">
        <Link
          href="/employee/orders"
          className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-orange-600"
        >
          <ArrowLeft size={17} />
          Back to Orders
        </Link>

        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle className="mx-auto mb-3 h-9 w-9 text-red-500" />
          <h2 className="font-semibold text-red-800">Unable to load order</h2>
          <p className="mt-2 text-sm text-red-700">
            {error || "Order not found."}
          </p>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {refreshing ? "Retrying..." : "Try Again"}
          </button>
        </div>
      </div>
    );
  }

  const nextStatuses = STATUS_TRANSITIONS[order.status] ?? [];
  const isHomeDelivery = order.fulfillmentType === "HOME_DELIVERY";

  const deliveryAddress = [
    order.addressLine,
    order.city,
    order.state,
    order.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/employee/orders"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-orange-600"
          >
            <ArrowLeft size={17} />
            Back to Orders
          </Link>

          <h1 className="text-2xl font-bold text-gray-900">Order Details</h1>
          <p className="mt-1 text-sm text-gray-500">{order.orderNumber}</p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          aria-busy={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Order summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-orange-50 p-2.5 text-orange-600">
              <Package size={21} />
            </div>
            <div>
              <p className="text-xs text-gray-500">Order Number</p>
              <p className="mt-1 text-sm font-semibold text-gray-900">
                {order.orderNumber}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
              <Clock size={21} />
            </div>
            <div>
              <p className="text-xs text-gray-500">Order Date</p>
              <p className="mt-1 text-sm font-semibold text-gray-900">
                {formatDate(order.createdAt)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-green-50 p-2.5 text-green-600">
              <CreditCard size={21} />
            </div>
            <div>
              <p className="text-xs text-gray-500">Order Total</p>
              <p className="mt-1 text-lg font-bold text-gray-900">
                {formatCurrency(order.totalAmount)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="mb-2 text-xs text-gray-500">Current Status</p>
          <StatusBadge status={order.status} />
        </div>
      </div>

      {/* Status management */}
      <SectionCard
        title="Order Status Management"
        icon={<RefreshCw size={19} />}
      >
        {nextStatuses.length > 0 ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="nextStatus"
                className="mb-2 block text-sm font-medium text-gray-700"
              >
                Next order status
              </label>

              <select
                id="nextStatus"
                value={selectedStatus}
                onChange={(event) => setSelectedStatus(event.target.value)}
                disabled={updatingStatus}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm text-gray-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {nextStatuses.map((status) => (
                  <option key={status} value={status}>
                    {formatStatus(status)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => void handleStatusUpdate()}
              disabled={updatingStatus || !selectedStatus}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updatingStatus ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <CheckCircle2 size={17} />
              )}
              {updatingStatus ? "Updating..." : "Update Status"}
            </button>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-4">
            <CheckCircle2 className="mt-0.5 text-gray-500" size={19} />
            <div>
              <p className="text-sm font-semibold text-gray-800">
                No further status updates available
              </p>
              <p className="mt-1 text-xs text-gray-500">
                This order is currently {formatStatus(order.status)}.
                Cancellation and refunds are not available in the employee
                workspace.
              </p>
            </div>
          </div>
        )}
      </SectionCard>

      {/* Customer and delivery */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <SectionCard
          title="Customer Information"
          icon={<UserRound size={19} />}
        >
          <div className="space-y-4">
            <DetailRow label="Customer Name" value={order.user.name} />
            <DetailRow label="Email" value={order.user.email} />
            <DetailRow
              label="Phone"
              value={order.user.phone || order.deliveryPhone}
            />
            <DetailRow label="Customer ID" value={order.user.id} />
            <DetailRow label="Role" value={order.user.role} />
          </div>
        </SectionCard>

        <SectionCard
          title="Fulfillment Information"
          icon={isHomeDelivery ? <Truck size={19} /> : <Store size={19} />}
        >
          <div className="space-y-4">
            <DetailRow
              label="Fulfillment Method"
              value={isHomeDelivery ? "Home Delivery" : "Store Pickup"}
            />

            {isHomeDelivery ? (
              <>
                <DetailRow label="Recipient" value={order.deliveryName} />
                <DetailRow label="Contact Number" value={order.deliveryPhone} />

                <div className="border-t border-gray-100 pt-4">
                  <p className="mb-2 text-sm text-gray-500">Delivery Address</p>
                  <div className="flex items-start gap-2">
                    <MapPin
                      size={17}
                      className="mt-0.5 shrink-0 text-orange-600"
                    />
                    <p className="text-sm leading-6 text-gray-800">
                      {deliveryAddress || "No delivery address available"}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <p className="rounded-lg bg-orange-50 p-4 text-sm leading-6 text-orange-800">
                This order is configured for store pickup. The customer should
                collect the order once it is marked ready.
              </p>
            )}
          </div>
        </SectionCard>
      </div>

      {/* Order items */}
      <SectionCard
        title={`Order Items (${order.items.length})`}
        icon={<Package size={19} />}
      >
        {order.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">
            No items found in this order.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left">
              <thead>
                <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                  <th className="px-3 py-3 font-semibold">Product</th>
                  <th className="px-3 py-3 font-semibold">SKU</th>
                  <th className="px-3 py-3 font-semibold">Dimensions</th>
                  <th className="px-3 py-3 font-semibold">Quantity</th>
                  <th className="px-3 py-3 font-semibold">Unit Price</th>
                  <th className="px-3 py-3 text-right font-semibold">Total</th>
                </tr>
              </thead>

              <tbody>
                {order.items.map((item) => {
                  const dimensions =
                    item.width !== null && item.height !== null
                      ? `${item.width} × ${item.height} in`
                      : "—";

                  return (
                    <tr
                      key={item.id}
                      className="border-b border-gray-100 last:border-0"
                    >
                      <td className="px-3 py-4">
                        <p className="font-medium text-gray-900">
                          {item.product?.slug ? (
                            <Link
                              href={`/products/${item.product.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-orange-600"
                            >
                              {item.productName}
                              <ExternalLink size={13} />
                            </Link>
                          ) : (
                            item.productName
                          )}
                        </p>

                        {item.product ? (
                          <p className="mt-1 text-xs text-gray-400">
                            Product ID: {item.product.id}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-gray-400">
                            Product no longer available
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-4 text-sm text-gray-600">
                        {item.sku}
                      </td>

                      <td className="px-3 py-4 text-sm text-gray-600">
                        <p>{dimensions}</p>
                        {item.area !== null && (
                          <p className="mt-1 text-xs text-gray-400">
                            Area: {item.area} sq. ft.
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-4 text-sm text-gray-600">
                        {item.quantity} {item.unit}
                      </td>

                      <td className="px-3 py-4 text-sm text-gray-600">
                        {formatCurrency(item.unitPrice)}
                      </td>

                      <td className="px-3 py-4 text-right text-sm font-semibold text-gray-900">
                        {formatCurrency(item.totalPrice)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Financial summary */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <SectionCard title="Order Notes" icon={<AlertCircle size={19} />}>
          <p className="whitespace-pre-wrap text-sm leading-6 text-gray-600">
            {order.notes || "No additional notes for this order."}
          </p>

          <div className="mt-5 border-t border-gray-100 pt-4">
            <DetailRow
              label="Last Updated"
              value={formatDate(order.updatedAt)}
            />
          </div>
        </SectionCard>

        <SectionCard title="Payment Summary" icon={<CreditCard size={19} />}>
          <div className="space-y-4">
            <DetailRow
              label="Subtotal"
              value={formatCurrency(order.subtotal)}
            />
            <DetailRow label="GST" value={formatCurrency(order.taxAmount)} />
            <DetailRow
              label="Delivery Charge"
              value={formatCurrency(order.deliveryCharge)}
            />

            <div className="border-t border-gray-200 pt-4">
              <DetailRow
                label="Grand Total"
                value={
                  <span className="text-lg font-bold text-orange-600">
                    {formatCurrency(order.totalAmount)}
                  </span>
                }
              />
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Payment transactions */}
      <SectionCard
        title={`Payment Transactions (${order.payments.length})`}
        icon={<CreditCard size={19} />}
      >
        {order.payments.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">
            No payment records found.
          </p>
        ) : (
          <div className="space-y-5">
            {order.payments.map((payment, index) => (
              <div
                key={payment.id}
                className="rounded-lg border border-gray-200 p-4"
              >
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">
                      Payment {order.payments.length - index}
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      {formatDate(payment.createdAt)}
                    </p>
                  </div>

                  <PaymentBadge status={payment.status} />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DetailRow label="Payment Method" value={payment.method} />
                  <DetailRow
                    label="Amount"
                    value={formatCurrency(payment.amount)}
                  />
                  <DetailRow
                    label="Transaction ID"
                    value={payment.transactionId}
                  />
                  <DetailRow
                    label="Gateway Order ID"
                    value={payment.gatewayOrderId}
                  />
                  <DetailRow
                    label="Gateway Payment ID"
                    value={payment.gatewayPaymentId}
                  />
                  <DetailRow
                    label="Gateway Refund ID"
                    value={payment.gatewayRefundId}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
