"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  ArrowLeft,
  Package,
  Truck,
  Store,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  MapPin,
  CreditCard,
  RefreshCw,
  ClipboardList,
  Clock,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "react-toastify";

import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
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
  | "REFUND_PENDING"
  | "COD_PENDING"
  | "COD_COLLECTED";

type PaymentMethod = "COD" | "ONLINE";
type FulfillmentType = "HOME_DELIVERY" | "STORE_PICKUP";
type OrderFilter = "ALL" | "ACTIVE" | "COMPLETED" | "CANCELLED";

const PAGE_SIZE = 20;

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

interface Payment {
  id: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: string | number;
  transactionId?: string | null;
  createdAt: string;
}

interface OrderItem {
  id: string;
  productId: string | null;
  productName: string;
  sku: string;
  unit: string;
  quantity: string | number;
  width: string | number | null;
  height: string | number | null;
  area: string | number | null;
  unitPrice: string | number;
  totalPrice: string | number;
}

interface Order {
  id: string;
  orderNumber: string;
  fulfillmentType: FulfillmentType;
  status: OrderStatus;
  subtotal: string | number;
  taxAmount: string | number;
  deliveryCharge: string | number;
  totalAmount: string | number;
  createdAt: string;
  payments: Payment[];
  _count: {
    items: number;
  };
}

interface OrderDetails extends Omit<Order, "_count"> {
  deliveryName: string | null;
  deliveryPhone: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  notes: string | null;
  updatedAt: string;
  items: OrderItem[];
  payments: Payment[];
}

interface OrdersSummary {
  total: number;
  active: number;
  completed: number;
  cancelled: number;
}

interface OrdersPagination {
  page: number;
  limit: number;
  totalOrders: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

interface OrdersResponse {
  success: boolean;
  message?: string;
  orders: Order[];
  pagination: OrdersPagination;
  summary: OrdersSummary;
}

interface OrderDetailsResponse {
  success: boolean;
  message?: string;
  order: OrderDetails;
}

const EMPTY_SUMMARY: OrdersSummary = {
  total: 0,
  active: 0,
  completed: 0,
  cancelled: 0,
};

const EMPTY_PAGINATION: OrdersPagination = {
  page: 1,
  limit: PAGE_SIZE,
  totalOrders: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};

const formatCurrency = (amount: string | number) =>
  currencyFormatter.format(Number(amount));

const formatDate = (date: string) => dateFormatter.format(new Date(date));

const formatDateTime = (date: string) =>
  dateTimeFormatter.format(new Date(date));

const formatLabel = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const getOrderStatusStyle = (status: OrderStatus) => {
  switch (status) {
    case "DELIVERED":
    case "COLLECTED":
      return "bg-green-50 text-green-700";
    case "CANCELLED":
      return "bg-red-50 text-red-700";
    case "SHIPPED":
    case "READY_FOR_PICKUP":
      return "bg-blue-50 text-blue-700";
    case "PROCESSING":
    case "PACKED":
      return "bg-purple-50 text-purple-700";
    default:
      return "bg-orange-50 text-orange-700";
  }
};

const getPaymentStatusStyle = (status: PaymentStatus) => {
  switch (status) {
    case "PAID":
    case "COD_COLLECTED":
      return "bg-green-50 text-green-700";
    case "FAILED":
    case "REFUNDED":
      return "bg-red-50 text-red-700";
    default:
      return "bg-amber-50 text-amber-700";
  }
};

const getLatestPayment = (payments: Payment[]) => payments?.[0] || null;

const getPaymentLabel = (payment: Payment | null) => {
  if (!payment) return "Payment not recorded";

  return `${formatLabel(payment.method)} · ${formatLabel(payment.status)}`;
};

function CustomerOrdersContent() {
  const { user } = useAuth();

  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<OrdersSummary>(EMPTY_SUMMARY);
  const [pagination, setPagination] =
    useState<OrdersPagination>(EMPTY_PAGINATION);

  const [page, setPage] = useState(1);
  const [activeFilter, setActiveFilter] = useState<OrderFilter>("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] = useState<
    Record<string, OrderDetails>
  >({});
  const [loadingDetailsId, setLoadingDetailsId] = useState<string | null>(null);

  const detailsRequestRef = useRef<{
    orderId: string;
    controller: AbortController;
  } | null>(null);

  const fetchOrders = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const query = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
          status: activeFilter,
        });

        const response = await apiRequest<OrdersResponse>(
          `/orders?${query.toString()}`,
          { signal },
        );

        if (signal?.aborted) return;

        setOrders(response.orders || []);
        setSummary(response.summary || EMPTY_SUMMARY);
        setPagination(response.pagination || EMPTY_PAGINATION);
        setError("");
      } catch (err) {
        if (signal?.aborted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load your orders.",
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page, activeFilter],
  );

  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void fetchOrders(controller.signal);
      }
    });

    return () => {
      controller.abort();
    };
  }, [fetchOrders]);
  useEffect(() => {
    return () => {
      detailsRequestRef.current?.controller.abort();
    };
  }, []);

  const handleRefresh = () => {
    setLoading(true);
    setError("");
    void fetchOrders();
  };

  const cancelDetailsRequest = () => {
    detailsRequestRef.current?.controller.abort();
    detailsRequestRef.current = null;
    setLoadingDetailsId(null);
  };

  const handleFilterChange = (filter: OrderFilter) => {
    if (filter === activeFilter) return;

    cancelDetailsRequest();
    setExpandedOrderId(null);
    setLoading(true);
    setError("");
    setActiveFilter(filter);
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage === page) return;

    cancelDetailsRequest();
    setExpandedOrderId(null);
    setLoading(true);
    setError("");
    setPage(nextPage);
  };

  const handleToggleDetails = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      cancelDetailsRequest();
      setExpandedOrderId(null);
      return;
    }

    cancelDetailsRequest();
    setExpandedOrderId(orderId);

    if (orderDetails[orderId]) return;

    const controller = new AbortController();

    detailsRequestRef.current = {
      orderId,
      controller,
    };

    try {
      setLoadingDetailsId(orderId);

      const response = await apiRequest<OrderDetailsResponse>(
        `/orders/${orderId}`,
        { signal: controller.signal },
      );

      if (controller.signal.aborted) return;

      setOrderDetails((previous) => ({
        ...previous,
        [orderId]: response.order,
      }));
    } catch (err) {
      if (controller.signal.aborted) return;

      toast.error(
        err instanceof Error ? err.message : "Unable to load order details.",
      );

      setExpandedOrderId(null);
    } finally {
      if (!controller.signal.aborted) {
        detailsRequestRef.current = null;
        setLoadingDetailsId(null);
      }
    }
  };

  const filterOptions: {
    label: string;
    value: OrderFilter;
    count: number;
  }[] = [
    { label: "All Orders", value: "ALL", count: summary.total },
    { label: "Active", value: "ACTIVE", count: summary.active },
    { label: "Completed", value: "COMPLETED", count: summary.completed },
    { label: "Cancelled", value: "CANCELLED", count: summary.cancelled },
  ];

  return (
    <main className="min-h-screen bg-stone-100">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2">
            <div className="rounded-xl bg-orange-600 p-2 text-white">
              <ShoppingBag size={23} />
            </div>

            <span className="text-2xl font-extrabold tracking-tight text-gray-900">
              Build<span className="text-orange-600">Mart</span>
            </span>
          </Link>

          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold text-gray-900">{user?.name}</p>
            <p className="text-xs text-gray-500">Customer account</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <Link
            href="/dashboard"
            className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-gray-500 transition hover:text-orange-600"
          >
            <ArrowLeft size={17} />
            Back to Dashboard
          </Link>

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-orange-600">
                Customer Account
              </p>

              <h1 className="mt-2 text-3xl font-bold text-gray-900">
                My Orders
              </h1>

              <p className="mt-2 text-sm text-gray-500">
                View your purchases and track your order progress.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 transition hover:border-orange-200 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh Orders
            </button>
          </div>
        </div>

        {!loading && !error && summary.total > 0 && (
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-500">
                  Total Orders
                </p>
                <div className="rounded-xl bg-orange-50 p-3 text-orange-600">
                  <Package size={21} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-gray-900">
                {summary.total}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-500">
                  Active Orders
                </p>
                <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                  <Truck size={21} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-gray-900">
                {summary.active}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-500">
                  Completed Orders
                </p>
                <div className="rounded-xl bg-green-50 p-3 text-green-600">
                  <CheckCircle2 size={21} />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-gray-900">
                {summary.completed}
              </p>
            </div>
          </div>
        )}

        <section className="mb-6 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-2 shadow-sm">
          <div className="flex min-w-max gap-2">
            {filterOptions.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => handleFilterChange(filter.value)}
                disabled={loading}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                  activeFilter === filter.value
                    ? "bg-orange-600 text-white shadow-sm"
                    : "text-gray-600 hover:bg-orange-50 hover:text-orange-600"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                {filter.label}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    activeFilter === filter.value
                      ? "bg-white/20 text-white"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {filter.count}
                </span>
              </button>
            ))}
          </div>
        </section>

        {loading && (
          <div className="rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-orange-100 border-t-orange-600" />
            <p className="mt-4 font-semibold text-gray-700">
              Loading your orders...
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Please wait while we retrieve your order history.
            </p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-200 bg-white px-6 py-12 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
              <XCircle size={27} />
            </div>

            <h2 className="mt-4 text-lg font-bold text-gray-900">
              Unable to load orders
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">
              {error}
            </p>

            <button
              type="button"
              onClick={handleRefresh}
              className="mt-6 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
            >
              Try Again
            </button>
          </div>
        )}

        {!loading && !error && summary.total === 0 && (
          <div className="rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
              <ShoppingBag size={30} />
            </div>

            <h2 className="mt-5 text-xl font-bold text-gray-900">
              No orders yet
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
              You haven&apos;t placed any orders yet. Explore our collection of
              hardware and building materials to get started.
            </p>

            <Link
              href="/"
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
            >
              Start Shopping
              <ArrowLeft size={17} className="rotate-180" />
            </Link>
          </div>
        )}

        {!loading && !error && summary.total > 0 && orders.length === 0 && (
          <div className="rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center shadow-sm">
            <ClipboardList size={35} className="mx-auto text-gray-300" />
            <h2 className="mt-4 font-bold text-gray-900">
              No {activeFilter.toLowerCase()} orders
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              There are no orders in this category.
            </p>
          </div>
        )}

        {!loading && !error && orders.length > 0 && (
          <div className="space-y-5">
            {orders.map((order) => {
              const latestPayment = getLatestPayment(order.payments);
              const expanded = expandedOrderId === order.id;
              const details = orderDetails[order.id];

              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md"
                >
                  <div className="flex flex-col justify-between gap-4 border-b border-gray-100 p-5 sm:flex-row sm:items-center sm:px-6">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
                        Order Number
                      </p>

                      <h3 className="mt-1 text-lg font-bold text-gray-900">
                        {order.orderNumber}
                      </h3>

                      <p className="mt-2 flex items-center gap-2 text-sm text-gray-500">
                        <CalendarDays size={15} />
                        Placed on {formatDate(order.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${getOrderStatusStyle(order.status)}`}
                      >
                        {formatLabel(order.status)}
                      </span>

                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${getPaymentStatusStyle(latestPayment?.status || "PENDING")}`}
                      >
                        {latestPayment
                          ? formatLabel(latestPayment.status)
                          : "Payment Pending"}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
                    <div>
                      <p className="text-xs font-medium text-gray-400">Items</p>
                      <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-gray-800">
                        <Package size={17} className="text-orange-500" />
                        {order._count.items}{" "}
                        {order._count.items === 1 ? "Product" : "Products"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-gray-400">
                        Fulfillment
                      </p>
                      <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-gray-800">
                        {order.fulfillmentType === "HOME_DELIVERY" ? (
                          <Truck size={17} className="text-orange-500" />
                        ) : (
                          <Store size={17} className="text-orange-500" />
                        )}
                        {formatLabel(order.fulfillmentType)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-gray-400">
                        Payment
                      </p>
                      <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-gray-800">
                        <CreditCard size={17} className="text-orange-500" />
                        {latestPayment
                          ? formatLabel(latestPayment.method)
                          : "Not available"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-gray-400">
                        Total Amount
                      </p>
                      <p className="mt-2 text-lg font-bold text-gray-900">
                        {formatCurrency(order.totalAmount)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-3 border-t border-gray-100 bg-stone-50 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                    <p className="text-xs text-gray-500">
                      {getPaymentLabel(latestPayment)}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/orders/${order.id}`}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-orange-200 bg-white px-5 py-2.5 text-sm font-semibold text-orange-600 transition hover:bg-orange-50"
                      >
                        View Full Order
                        <ArrowLeft size={16} className="rotate-180" />
                      </Link>

                      <button
                        type="button"
                        onClick={() => void handleToggleDetails(order.id)}
                        disabled={loadingDetailsId === order.id}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {loadingDetailsId === order.id
                          ? "Loading details..."
                          : expanded
                            ? "Hide Details"
                            : "Quick View"}

                        {expanded ? (
                          <ChevronUp size={17} />
                        ) : (
                          <ChevronDown size={17} />
                        )}
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="border-t border-gray-200 p-5 sm:p-6">
                      {loadingDetailsId === order.id && !details ? (
                        <div className="py-8 text-center">
                          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-orange-100 border-t-orange-600" />
                          <p className="mt-3 text-sm text-gray-500">
                            Loading order details...
                          </p>
                        </div>
                      ) : details ? (
                        <div className="space-y-7">
                          <section>
                            <h4 className="mb-4 flex items-center gap-2 font-bold text-gray-900">
                              <Package size={19} className="text-orange-600" />
                              Ordered Products
                            </h4>

                            <div className="overflow-x-auto rounded-xl border border-gray-200">
                              <table className="w-full min-w-[650px] text-left text-sm">
                                <thead className="bg-stone-50 text-xs uppercase text-gray-500">
                                  <tr>
                                    <th className="px-4 py-3">Product</th>
                                    <th className="px-4 py-3">Quantity</th>
                                    <th className="px-4 py-3">Unit Price</th>
                                    <th className="px-4 py-3 text-right">
                                      Total
                                    </th>
                                  </tr>
                                </thead>

                                <tbody className="divide-y divide-gray-100">
                                  {details.items.map((item) => (
                                    <tr key={item.id}>
                                      <td className="px-4 py-4">
                                        <p className="font-semibold text-gray-900">
                                          {item.productName}
                                        </p>
                                        <p className="mt-1 text-xs text-gray-400">
                                          SKU: {item.sku}
                                        </p>

                                        {item.width && item.height && (
                                          <p className="mt-1 text-xs text-gray-500">
                                            Dimensions: {item.width} ×{" "}
                                            {item.height}
                                          </p>
                                        )}
                                      </td>

                                      <td className="px-4 py-4 text-gray-700">
                                        {item.quantity} {formatLabel(item.unit)}
                                      </td>

                                      <td className="px-4 py-4 text-gray-700">
                                        {formatCurrency(item.unitPrice)}
                                      </td>

                                      <td className="px-4 py-4 text-right font-semibold text-gray-900">
                                        {formatCurrency(item.totalPrice)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </section>

                          {details.fulfillmentType === "HOME_DELIVERY" && (
                            <section>
                              <h4 className="mb-3 flex items-center gap-2 font-bold text-gray-900">
                                <MapPin size={19} className="text-orange-600" />
                                Delivery Address
                              </h4>

                              <div className="rounded-xl border border-gray-200 bg-stone-50 p-4">
                                <p className="font-semibold text-gray-900">
                                  {details.deliveryName || "Customer"}
                                </p>

                                <p className="mt-2 text-sm leading-6 text-gray-600">
                                  {details.addressLine}
                                  <br />
                                  {details.city}, {details.state}
                                  {details.postalCode
                                    ? ` - ${details.postalCode}`
                                    : ""}
                                </p>

                                {details.deliveryPhone && (
                                  <p className="mt-2 text-sm text-gray-600">
                                    Phone: {details.deliveryPhone}
                                  </p>
                                )}
                              </div>
                            </section>
                          )}

                          {details.fulfillmentType === "STORE_PICKUP" && (
                            <section>
                              <h4 className="mb-3 flex items-center gap-2 font-bold text-gray-900">
                                <Store size={19} className="text-orange-600" />
                                Store Pickup
                              </h4>

                              <p className="rounded-xl border border-gray-200 bg-stone-50 p-4 text-sm text-gray-600">
                                This order is scheduled for collection at the
                                store.
                              </p>
                            </section>
                          )}

                          <section>
                            <h4 className="mb-3 font-bold text-gray-900">
                              Price Summary
                            </h4>

                            <div className="rounded-xl border border-gray-200 p-4">
                              <div className="space-y-3 text-sm">
                                <div className="flex justify-between text-gray-600">
                                  <span>Subtotal</span>
                                  <span>
                                    {formatCurrency(details.subtotal)}
                                  </span>
                                </div>

                                <div className="flex justify-between text-gray-600">
                                  <span>Tax</span>
                                  <span>
                                    {formatCurrency(details.taxAmount)}
                                  </span>
                                </div>

                                <div className="flex justify-between text-gray-600">
                                  <span>Delivery Charge</span>
                                  <span>
                                    {formatCurrency(details.deliveryCharge)}
                                  </span>
                                </div>

                                <div className="border-t border-gray-200 pt-3">
                                  <div className="flex justify-between text-base font-bold text-gray-900">
                                    <span>Grand Total</span>
                                    <span className="text-orange-600">
                                      {formatCurrency(details.totalAmount)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </section>

                          <section>
                            <h4 className="mb-3 flex items-center gap-2 font-bold text-gray-900">
                              <CreditCard
                                size={19}
                                className="text-orange-600"
                              />
                              Payment Information
                            </h4>

                            {details.payments.length > 0 ? (
                              <div className="space-y-3">
                                {details.payments.map((payment) => (
                                  <div
                                    key={payment.id}
                                    className="flex flex-col justify-between gap-2 rounded-xl border border-gray-200 p-4 sm:flex-row sm:items-center"
                                  >
                                    <div>
                                      <p className="font-semibold text-gray-900">
                                        {formatLabel(payment.method)}
                                      </p>
                                      <p className="mt-1 text-xs text-gray-500">
                                        {formatDateTime(payment.createdAt)}
                                      </p>
                                    </div>

                                    <div className="flex items-center gap-3">
                                      <span className="font-semibold text-gray-900">
                                        {formatCurrency(payment.amount)}
                                      </span>

                                      <span
                                        className={`rounded-full px-3 py-1 text-xs font-semibold ${getPaymentStatusStyle(payment.status)}`}
                                      >
                                        {formatLabel(payment.status)}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="rounded-xl border border-gray-200 p-4 text-sm text-gray-500">
                                No payment information is available yet.
                              </p>
                            )}
                          </section>

                          {details.notes && (
                            <section>
                              <h4 className="mb-2 font-bold text-gray-900">
                                Order Notes
                              </h4>
                              <p className="rounded-xl bg-stone-50 p-4 text-sm text-gray-600">
                                {details.notes}
                              </p>
                            </section>
                          )}

                          <div className="flex items-center gap-2 text-xs text-gray-400">
                            <Clock size={14} />
                            Last updated: {formatDateTime(details.updatedAt)}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {!loading && !error && pagination.totalPages > 1 && (
          <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 sm:flex-row">
            <p className="text-sm text-gray-600">
              Page <span className="font-semibold">{pagination.page}</span> of{" "}
              <span className="font-semibold">{pagination.totalPages}</span>
              <span className="ml-2 text-gray-400">
                ({pagination.totalOrders} orders)
              </span>
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePageChange(Math.max(1, page - 1))}
                disabled={!pagination.hasPreviousPage || loading}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:border-orange-200 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={17} />
                Previous
              </button>

              <button
                type="button"
                onClick={() => handlePageChange(page + 1)}
                disabled={!pagination.hasNextPage || loading}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:border-orange-200 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}

        {!loading && !error && (
          <section className="mt-8 flex flex-col gap-4 rounded-2xl border border-orange-100 bg-orange-50 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-white p-3 text-orange-600">
                <ShoppingBag size={25} />
              </div>

              <div>
                <h3 className="font-bold text-gray-900">
                  Ready for your next project?
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  Explore our collection of quality building materials.
                </p>
              </div>
            </div>

            <Link
              href="/"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
            >
              Explore Products
              <ArrowLeft size={17} className="rotate-180" />
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}

export default function CustomerOrdersPage() {
  return (
    <ProtectedRoute allowedRoles={["CUSTOMER"]}>
      <CustomerOrdersContent />
    </ProtectedRoute>
  );
}
