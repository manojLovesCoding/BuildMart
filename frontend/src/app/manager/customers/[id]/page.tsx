"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  UserRound,
  Mail,
  Phone,
  MapPin,
  ShoppingBag,
  CalendarDays,
  RefreshCw,
  Power,
  ChevronLeft,
  ChevronRight,
  Package,
  CreditCard,
  Truck,
  Store,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Star,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type Address = {
  id: string;
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

type Payment = {
  id?: string;
  method: string;
  status: string;
  amount: string | number;
  transactionId?: string | null;
  gatewayPaymentId?: string | null;
  gatewayRefundId?: string | null;
};

type RecentOrder = {
  id: string;
  orderNumber: string;
  status: string;
  fulfillmentType: string;
  totalAmount: string | number;
  createdAt: string;
  payments: Payment[];
};

type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  addresses: Address[];
  totalOrders: number;
  totalSpent: string | number;
  recentOrders: RecentOrder[];
};

type OrderItem = {
  id: string;
  productName: string;
  sku: string | null;
  unit: string;
  quantity: string | number;
  width: string | number | null;
  height: string | number | null;
  totalPrice: string | number;
};

type CustomerOrder = {
  id: string;
  orderNumber: string;
  status: string;
  fulfillmentType: string;
  totalAmount: string | number;
  subtotal: string | number;
  taxAmount: string | number;
  deliveryCharge: string | number;
  createdAt: string;
  updatedAt: string;
  deliveryName: string | null;
  deliveryPhone: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  items: OrderItem[];
  payments: Payment[];
};

type CustomerResponse = {
  success: boolean;
  message: string;
  customer: Customer;
};

type CustomerOrdersResponse = {
  success: boolean;
  message: string;
  customer: {
    id: string;
    name: string;
    email: string;
  };
  orders: CustomerOrder[];
  pagination: {
    page: number;
    currentPage?: number;
    limit: number;
    total: number;
    totalOrders?: number;
    totalPages: number;
    hasNextPage?: boolean;
    hasPreviousPage?: boolean;
  };
};

type CustomerStatusResponse = {
  success: boolean;
  message: string;
  customer: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
    updatedAt: string;
  };
};

const ITEMS_PER_PAGE = 10;

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const formatPrice = (price: string | number) => {
  const amount = Number(price);

  return Number.isFinite(amount) ? inrFormatter.format(amount) : "—";
};

const formatDate = (date: string) => {
  const parsedDate = new Date(date);

  return Number.isNaN(parsedDate.getTime())
    ? "—"
    : dateFormatter.format(parsedDate);
};

const formatLabel = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const getStatusStyle = (status: string) => {
  switch (status) {
    case "DELIVERED":
    case "COLLECTED":
    case "PAID":
    case "COD_COLLECTED":
    case "REFUNDED":
      return "bg-green-50 text-green-700";

    case "CANCELLED":
    case "FAILED":
      return "bg-red-50 text-red-700";

    case "REFUND_PENDING":
    case "PENDING":
    case "COD_PENDING":
    case "PROCESSING":
    case "PACKED":
    case "SHIPPED":
    case "READY_FOR_PICKUP":
      return "bg-amber-50 text-amber-700";

    default:
      return "bg-stone-100 text-stone-600";
  }
};

const getStatusIcon = (status: string) => {
  switch (status) {
    case "DELIVERED":
    case "COLLECTED":
    case "PAID":
    case "COD_COLLECTED":
    case "REFUNDED":
      return <CheckCircle2 size={14} />;

    case "CANCELLED":
    case "FAILED":
      return <XCircle size={14} />;

    default:
      return <Clock size={14} />;
  }
};

export default function ManagerCustomerDetailsPage() {
  const params = useParams<{ id: string }>();
  const customerId = params.id;

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [error, setError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [actionError, setActionError] = useState("");
  const [statusUpdating, setStatusUpdating] = useState(false);

  const statusUpdatingRef = useRef(false);

  // Fetch customer details.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;

      try {
        setError("");

        const response = await apiRequest<CustomerResponse>(
          `/manager/customers/${customerId}`,
          {
            signal: controller.signal,
          },
        );

        if (!controller.signal.aborted) {
          setCustomer(response.customer);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load customer details.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    });

    return () => controller.abort();
  }, [customerId, refreshKey]);

  // Fetch paginated customer order history.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;

      try {
        setOrdersError("");

        const queryParams = new URLSearchParams({
          page: String(currentPage),
          limit: String(ITEMS_PER_PAGE),
        });

        const response = await apiRequest<CustomerOrdersResponse>(
          `/manager/customers/${customerId}/orders?${queryParams.toString()}`,
          {
            signal: controller.signal,
          },
        );

        if (!controller.signal.aborted) {
          setOrders(response.orders);
          setTotalOrders(
            response.pagination.totalOrders ?? response.pagination.total,
          );
          setTotalPages(Math.max(response.pagination.totalPages, 1));
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setOrdersError(
            err instanceof Error
              ? err.message
              : "Unable to load order history.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setOrdersLoading(false);
        }
      }
    });

    return () => controller.abort();
  }, [customerId, currentPage, refreshKey]);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setOrdersLoading(true);
    setError("");
    setOrdersError("");
    setRefreshKey((current) => current + 1);
  }, []);

  const handleToggleStatus = async () => {
    if (!customer || statusUpdatingRef.current) return;

    const action = customer.isActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${customer.name}"?`,
    );

    if (!confirmed) return;

    statusUpdatingRef.current = true;

    try {
      setActionError("");
      setStatusUpdating(true);

      const response = await apiRequest<CustomerStatusResponse>(
        `/manager/customers/${customer.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isActive: !customer.isActive,
          }),
        },
      );

      setCustomer((current) =>
        current
          ? {
              ...current,
              isActive: response.customer.isActive,
              updatedAt: response.customer.updatedAt,
            }
          : current,
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : `Unable to ${action} customer.`,
      );
    } finally {
      statusUpdatingRef.current = false;
      setStatusUpdating(false);
    }
  };

  if (loading && !customer) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-stone-200" />

        <div className="h-40 animate-pulse rounded-2xl bg-stone-100" />

        <div className="grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-28 animate-pulse rounded-2xl bg-stone-100"
            />
          ))}
        </div>

        <div className="h-64 animate-pulse rounded-2xl bg-stone-100" />
      </div>
    );
  }

  if (error && !customer) {
    return (
      <div className="space-y-5">
        <Link
          href="/manager/customers"
          className="inline-flex items-center gap-2 text-sm font-semibold text-stone-600 hover:text-orange-600"
        >
          <ArrowLeft size={17} />
          Back to Customers
        </Link>

        <div
          className="rounded-2xl border border-red-200 bg-red-50 p-6"
          role="alert"
        >
          <div className="flex items-center gap-2 font-semibold text-red-700">
            <AlertCircle size={19} />
            Unable to load customer
          </div>

          <p className="mt-2 text-sm text-red-600">{error}</p>

          <button
            type="button"
            onClick={handleRefresh}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!customer) return null;

  const activeOrders = customer.recentOrders.filter(
    (order) => !["DELIVERED", "COLLECTED", "CANCELLED"].includes(order.status),
  ).length;

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/manager/customers"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-stone-500 transition hover:text-orange-600"
          >
            <ArrowLeft size={16} />
            Back to Customers
          </Link>

          <h2 className="text-2xl font-bold text-stone-900">
            Customer Details
          </h2>

          <p className="mt-1 text-sm text-stone-500">
            View customer information, addresses and order history.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || ordersLoading}
          aria-label="Refresh customer details and order history"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={loading || ordersLoading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* Customer profile */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-2xl font-bold text-orange-700">
              {customer.name.charAt(0).toUpperCase()}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold text-stone-900">
                  {customer.name}
                </h3>

                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    customer.isActive
                      ? "bg-green-50 text-green-700"
                      : "bg-stone-100 text-stone-600"
                  }`}
                >
                  {customer.isActive ? "Active" : "Inactive"}
                </span>
              </div>

              <p className="mt-1 text-sm text-stone-500">BuildMart Customer</p>

              <div className="mt-3 flex flex-col gap-2 text-sm text-stone-600 sm:flex-row sm:flex-wrap sm:gap-4">
                <span className="flex items-center gap-2">
                  <Mail size={15} className="text-stone-400" />
                  {customer.email}
                </span>

                <span className="flex items-center gap-2">
                  <Phone size={15} className="text-stone-400" />
                  {customer.phone || "No phone number"}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleStatus()}
            disabled={statusUpdating}
            aria-busy={statusUpdating}
            className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
              customer.isActive
                ? "border-red-200 text-red-600 hover:bg-red-50"
                : "border-green-200 text-green-700 hover:bg-green-50"
            }`}
          >
            {statusUpdating ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <Power size={16} />
            )}

            {customer.isActive ? "Deactivate Customer" : "Activate Customer"}
          </button>
        </div>

        {actionError && (
          <div
            className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            role="alert"
          >
            <p>{actionError}</p>

            <button
              type="button"
              onClick={() => setActionError("")}
              aria-label="Dismiss error"
              className="font-semibold"
            >
              ×
            </button>
          </div>
        )}

        <div className="mt-6 grid gap-3 border-t border-stone-100 pt-5 sm:grid-cols-2">
          <div className="flex items-center gap-3 text-sm text-stone-600">
            <CalendarDays size={17} className="text-stone-400" />

            <span>
              Joined on{" "}
              <strong className="font-semibold text-stone-800">
                {formatDate(customer.createdAt)}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-3 text-sm text-stone-600">
            <UserRound size={17} className="text-stone-400" />

            <span>
              Customer ID{" "}
              <strong className="font-mono text-xs font-medium text-stone-800">
                {customer.id}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Total Orders</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {customer.totalOrders}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <ShoppingBag size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Total Spent</p>
              <p className="mt-2 text-xl font-bold text-stone-900">
                {formatPrice(customer.totalSpent)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-50 text-green-600">
              <CreditCard size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Saved Addresses</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {customer.addresses.length}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <MapPin size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Active Recent Orders</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {activeOrders}
              </p>
              <p className="mt-1 text-xs text-stone-400">Of latest 5 orders</p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Package size={23} />
            </div>
          </div>
        </div>
      </div>

      {/* Saved addresses */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-stone-900">
              Saved Addresses
            </h3>

            <p className="mt-1 text-sm text-stone-500">
              Addresses saved by this customer.
            </p>
          </div>

          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-600">
            {customer.addresses.length}{" "}
            {customer.addresses.length === 1 ? "Address" : "Addresses"}
          </span>
        </div>

        {customer.addresses.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white px-5 py-12 text-center">
            <MapPin size={28} className="mx-auto text-stone-300" />

            <p className="mt-3 font-semibold text-stone-800">
              No saved addresses
            </p>

            <p className="mt-1 text-sm text-stone-500">
              This customer has not saved any addresses yet.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {customer.addresses.map((address) => (
              <div
                key={address.id}
                className="rounded-2xl border border-stone-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                      <MapPin size={19} />
                    </div>

                    <div>
                      <p className="font-semibold text-stone-900">
                        {address.fullName}
                      </p>

                      <p className="text-xs text-stone-500">{address.phone}</p>
                    </div>
                  </div>

                  {address.isDefault && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
                      <Star size={12} />
                      Default
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-1 text-sm leading-relaxed text-stone-600">
                  <p>{address.addressLine}</p>

                  <p>
                    {address.city}, {address.state} - {address.postalCode}
                  </p>

                  <p>{address.country}</p>
                </div>

                <div className="mt-4 border-t border-stone-100 pt-3 text-xs text-stone-400">
                  Added {formatDate(address.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent orders */}
      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-bold text-stone-900">Recent Orders</h3>

          <p className="mt-1 text-sm text-stone-500">
            The latest orders placed by this customer.
          </p>
        </div>

        {customer.recentOrders.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white px-5 py-12 text-center">
            <ShoppingBag size={28} className="mx-auto text-stone-300" />

            <p className="mt-3 font-semibold text-stone-800">
              No recent orders
            </p>

            <p className="mt-1 text-sm text-stone-500">
              This customer has not placed any orders yet.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
            <div className="divide-y divide-stone-100">
              {customer.recentOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/manager/orders/${order.id}`}
                      className="font-semibold text-stone-900 transition hover:text-orange-600"
                    >
                      {order.orderNumber}
                    </Link>

                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-500">
                      <span className="flex items-center gap-1">
                        <CalendarDays size={13} />
                        {formatDate(order.createdAt)}
                      </span>

                      <span className="flex items-center gap-1">
                        {order.fulfillmentType === "STORE_PICKUP" ? (
                          <Store size={13} />
                        ) : (
                          <Truck size={13} />
                        )}

                        {formatLabel(order.fulfillmentType)}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(order.status)}`}
                      >
                        {getStatusIcon(order.status)}
                        {formatLabel(order.status)}
                      </span>

                      {order.payments.map((payment, index) => (
                        <span
                          key={`${payment.method}-${payment.status}-${index}`}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${getStatusStyle(payment.status)}`}
                        >
                          {formatLabel(payment.method)} ·{" "}
                          {formatLabel(payment.status)}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <p className="text-base font-bold text-stone-900">
                      {formatPrice(order.totalAmount)}
                    </p>

                    <Link
                      href={`/manager/orders/${order.id}`}
                      className="rounded-lg border border-stone-200 px-3 py-2 text-sm font-semibold text-stone-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
                    >
                      View Order
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Complete order history */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h3 className="text-lg font-bold text-stone-900">
              Complete Order History
            </h3>

            <p className="mt-1 text-sm text-stone-500">
              All orders placed by this customer.
            </p>
          </div>

          <p className="text-sm text-stone-500">
            {totalOrders} order{totalOrders === 1 ? "" : "s"} found
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
          {ordersError && (
            <div
              className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              role="alert"
            >
              <p className="font-semibold">Unable to load order history</p>

              <p className="mt-1">{ordersError}</p>

              <button
                type="button"
                onClick={handleRefresh}
                className="mt-3 font-semibold underline"
              >
                Try again
              </button>
            </div>
          )}

          {!ordersError && ordersLoading && (
            <div className="space-y-4 p-5" aria-busy="true">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-16 animate-pulse rounded-xl bg-stone-100"
                />
              ))}
            </div>
          )}

          {!ordersError && !ordersLoading && orders.length === 0 && (
            <div className="px-5 py-12 text-center">
              <Package size={28} className="mx-auto text-stone-300" />

              <p className="mt-3 font-semibold text-stone-800">
                No orders found
              </p>

              <p className="mt-1 text-sm text-stone-500">
                There are no orders to display for this customer.
              </p>
            </div>
          )}

          {!ordersError && !ordersLoading && orders.length > 0 && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left">
                  <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Order</th>
                      <th className="px-5 py-4 font-semibold">Date</th>
                      <th className="px-5 py-4 font-semibold">Items</th>
                      <th className="px-5 py-4 font-semibold">Fulfillment</th>
                      <th className="px-5 py-4 font-semibold">Payment</th>
                      <th className="px-5 py-4 font-semibold">Status</th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Total
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-stone-100">
                    {orders.map((order) => (
                      <tr
                        key={order.id}
                        className="transition hover:bg-stone-50"
                      >
                        <td className="px-5 py-4">
                          <Link
                            href={`/manager/orders/${order.id}`}
                            className="text-sm font-semibold text-stone-900 hover:text-orange-600"
                          >
                            {order.orderNumber}
                          </Link>
                        </td>

                        <td className="px-5 py-4 text-sm text-stone-600">
                          {formatDate(order.createdAt)}
                        </td>

                        <td className="px-5 py-4 text-sm text-stone-600">
                          {order.items.length}
                        </td>

                        <td className="px-5 py-4">
                          <span className="inline-flex items-center gap-1.5 text-sm text-stone-600">
                            {order.fulfillmentType === "STORE_PICKUP" ? (
                              <Store size={15} />
                            ) : (
                              <Truck size={15} />
                            )}

                            {formatLabel(order.fulfillmentType)}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          {order.payments.length > 0 ? (
                            <div className="space-y-1">
                              {order.payments.map((payment, index) => (
                                <div
                                  key={`${payment.method}-${payment.status}-${index}`}
                                  className="text-xs text-stone-600"
                                >
                                  {formatLabel(payment.method)}

                                  <span className="ml-1 text-stone-400">
                                    ({formatLabel(payment.status)})
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-stone-400">
                              No payment
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(order.status)}`}
                          >
                            {getStatusIcon(order.status)}
                            {formatLabel(order.status)}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right text-sm font-bold text-stone-900">
                          {formatPrice(order.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col justify-between gap-3 border-t border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
                <p className="text-sm text-stone-500">
                  Showing {(currentPage - 1) * ITEMS_PER_PAGE + 1} to{" "}
                  {Math.min(currentPage * ITEMS_PER_PAGE, totalOrders)} of{" "}
                  {totalOrders} orders
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((page) => page - 1)}
                    disabled={currentPage <= 1 || ordersLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>

                  <span className="px-2 text-sm font-semibold text-stone-700">
                    {currentPage} / {totalPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setCurrentPage((page) => page + 1)}
                    disabled={currentPage >= totalPages || ordersLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
