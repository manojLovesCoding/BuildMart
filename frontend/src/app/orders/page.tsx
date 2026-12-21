"use client";

import { useEffect, useMemo, useState } from "react";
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
  | "COD_PENDING"
  | "COD_COLLECTED";

type PaymentMethod = "COD" | "ONLINE";

type FulfillmentType = "HOME_DELIVERY" | "STORE_PICKUP";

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

interface OrdersResponse {
  success: boolean;
  message: string;
  count: number;
  orders: Order[];
}

interface OrderDetailsResponse {
  success: boolean;
  message: string;
  order: OrderDetails;
}

type OrderFilter = "ALL" | "ACTIVE" | "COMPLETED" | "CANCELLED";

const formatCurrency = (amount: string | number) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount));
};

const formatDate = (date: string) => {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatDateTime = (date: string) => {
  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatLabel = (value: string) => {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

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

const isCompleted = (status: OrderStatus) => {
  return status === "DELIVERED" || status === "COLLECTED";
};

const isCancelled = (status: OrderStatus) => {
  return status === "CANCELLED";
};

function CustomerOrdersContent() {
  const { user } = useAuth();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [activeFilter, setActiveFilter] = useState<OrderFilter>("ALL");

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] = useState<
    Record<string, OrderDetails>
  >({});
  const [loadingDetailsId, setLoadingDetailsId] = useState<string | null>(null);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiRequest<OrdersResponse>("/orders");

      setOrders(response.orders || []);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to load your orders.";

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const loadOrders = async () => {
      try {
        const response = await apiRequest<OrdersResponse>("/orders");

        if (isMounted) {
          setOrders(response.orders || []);
          setError("");
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err instanceof Error ? err.message : "Unable to load your orders.",
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void loadOrders();

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredOrders = useMemo(() => {
    switch (activeFilter) {
      case "ACTIVE":
        return orders.filter(
          (order) => !isCompleted(order.status) && !isCancelled(order.status),
        );

      case "COMPLETED":
        return orders.filter((order) => isCompleted(order.status));

      case "CANCELLED":
        return orders.filter((order) => isCancelled(order.status));

      default:
        return orders;
    }
  }, [orders, activeFilter]);

  const filterOptions: {
    label: string;
    value: OrderFilter;
    count: number;
  }[] = [
    { label: "All Orders", value: "ALL", count: orders.length },
    {
      label: "Active",
      value: "ACTIVE",
      count: orders.filter(
        (order) => !isCompleted(order.status) && !isCancelled(order.status),
      ).length,
    },
    {
      label: "Completed",
      value: "COMPLETED",
      count: orders.filter((order) => isCompleted(order.status)).length,
    },
    {
      label: "Cancelled",
      value: "CANCELLED",
      count: orders.filter((order) => isCancelled(order.status)).length,
    },
  ];

  const handleToggleDetails = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }

    setExpandedOrderId(orderId);

    if (orderDetails[orderId]) {
      return;
    }

    try {
      setLoadingDetailsId(orderId);

      const response = await apiRequest<OrderDetailsResponse>(
        `/orders/${orderId}`,
      );

      setOrderDetails((previous) => ({
        ...previous,
        [orderId]: response.order,
      }));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to load order details.",
      );

      setExpandedOrderId(null);
    } finally {
      setLoadingDetailsId(null);
    }
  };

  const getLatestPayment = (payments: Payment[]) => {
    return payments?.[0] || null;
  };

  const getPaymentLabel = (payment: Payment | null) => {
    if (!payment) {
      return "Payment not recorded";
    }

    return `${formatLabel(payment.method)} · ${formatLabel(payment.status)}`;
  };

  return (
    <main className="min-h-screen bg-stone-100">
      {/* Header */}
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
        {/* Page heading */}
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
              onClick={() => void fetchOrders()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 transition hover:border-orange-200 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh Orders
            </button>
          </div>
        </div>

        {/* Order summary */}
        {!loading && !error && orders.length > 0 && (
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
                {orders.length}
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
                {
                  orders.filter(
                    (order) =>
                      !isCompleted(order.status) && !isCancelled(order.status),
                  ).length
                }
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
                {orders.filter((order) => isCompleted(order.status)).length}
              </p>
            </div>
          </div>
        )}

        {/* Filters */}
        <section className="mb-6 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-2 shadow-sm">
          <div className="flex min-w-max gap-2">
            {filterOptions.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setActiveFilter(filter.value)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                  activeFilter === filter.value
                    ? "bg-orange-600 text-white shadow-sm"
                    : "text-gray-600 hover:bg-orange-50 hover:text-orange-600"
                }`}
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

        {/* Loading */}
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

        {/* Error */}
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
              onClick={() => void fetchOrders()}
              className="mt-6 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
            >
              Try Again
            </button>
          </div>
        )}

        {/* No orders */}
        {!loading && !error && orders.length === 0 && (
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

        {/* Filter empty state */}
        {!loading &&
          !error &&
          orders.length > 0 &&
          filteredOrders.length === 0 && (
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

        {/* Orders list */}
        {!loading && !error && filteredOrders.length > 0 && (
          <div className="space-y-5">
            {filteredOrders.map((order) => {
              const latestPayment = getLatestPayment(order.payments);
              const expanded = expandedOrderId === order.id;
              const details = orderDetails[order.id];

              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md"
                >
                  {/* Order card header */}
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

                  {/* Order card information */}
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

                  {/* Order actions */}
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

                  {/* Expanded order details */}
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
                          {/* Products */}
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

                          {/* Address */}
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

                          {/* Price summary */}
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

                          {/* Payment details */}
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

                          {/* Order notes */}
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

        {/* Shopping prompt */}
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
