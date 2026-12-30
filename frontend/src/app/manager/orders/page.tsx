"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Eye,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type Payment = {
  id: string;
  method: string;
  status: string;
  amount: number | string;
  gatewayPaymentId: string | null;
  gatewayRefundId: string | null;
  createdAt: string;
  updatedAt: string;
};

type ManagerOrder = {
  id: string;
  orderNumber: string;
  status: string;
  fulfillmentType: string;
  totalAmount: number | string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
  payments: Payment[];
  _count: {
    items: number;
  };
};

type OrdersResponse = {
  success: boolean;
  orders: ManagerOrder[];
  pagination: {
    page: number;
    limit: number;
    totalOrders: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

const STATUS_OPTIONS = [
  "ALL",
  "PLACED",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "READY_FOR_PICKUP",
  "DELIVERED",
  "COLLECTED",
  "CANCELLED",
] as const;

const PAGE_SIZE = 10;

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

const numberFormatter = new Intl.NumberFormat("en-IN");

function formatCurrency(amount: number | string): string {
  const value = Number(amount);

  return Number.isFinite(value) ? currencyFormatter.format(value) : "—";
}

function formatDate(date: string): string {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "—";
  }

  return dateFormatter.format(parsedDate);
}

function formatStatus(status: string): string {
  return status.replaceAll("_", " ");
}

function getStatusStyle(status: string): string {
  switch (status) {
    case "DELIVERED":
    case "COLLECTED":
      return "bg-green-100 text-green-700";

    case "CONFIRMED":
    case "PROCESSING":
    case "PACKED":
      return "bg-blue-100 text-blue-700";

    case "SHIPPED":
    case "READY_FOR_PICKUP":
      return "bg-purple-100 text-purple-700";

    case "CANCELLED":
      return "bg-red-100 text-red-700";

    default:
      return "bg-orange-100 text-orange-700";
  }
}

function getPaymentStyle(status: string): string {
  switch (status) {
    case "PAID":
    case "COD_COLLECTED":
    case "REFUNDED":
      return "bg-green-100 text-green-700";

    case "FAILED":
    case "CANCELLED":
      return "bg-red-100 text-red-700";

    case "REFUND_PENDING":
    case "PENDING":
    case "COD_PENDING":
      return "bg-amber-100 text-amber-700";

    default:
      return "bg-stone-100 text-stone-600";
  }
}

export default function ManagerOrdersPage() {
  const [orders, setOrders] = useState<ManagerOrder[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("ALL");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState<
    OrdersResponse["pagination"] | null
  >(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeControllerRef = useRef<AbortController | null>(null);
  const refreshInProgressRef = useRef(false);

  const fetchOrdersData = useCallback(
    async (signal?: AbortSignal): Promise<OrdersResponse> => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      const trimmedSearch = search.trim();

      if (trimmedSearch) {
        params.set("search", trimmedSearch);
      }

      if (status !== "ALL") {
        params.set("status", status);
      }

      return apiRequest<OrdersResponse>(
        `/manager/orders?${params.toString()}`,
        { signal },
      );
    },
    [page, search, status],
  );

  const refreshOrders = useCallback(async (): Promise<void> => {
    if (refreshInProgressRef.current) {
      return;
    }

    refreshInProgressRef.current = true;

    activeControllerRef.current?.abort();

    const controller = new AbortController();
    activeControllerRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const response = await fetchOrdersData(controller.signal);

      if (!controller.signal.aborted) {
        setOrders(response.orders);
        setPagination(response.pagination);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Unable to load orders.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        refreshInProgressRef.current = false;

        if (activeControllerRef.current === controller) {
          activeControllerRef.current = null;
        }
      }
    }
  }, [fetchOrdersData]);

  useEffect(() => {
    const controller = new AbortController();

    activeControllerRef.current = controller;

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) {
        return;
      }

      try {
        const response = await fetchOrdersData(controller.signal);

        if (!controller.signal.aborted) {
          setOrders(response.orders);
          setPagination(response.pagination);
          setError(null);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : "Unable to load orders.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);

          if (activeControllerRef.current === controller) {
            activeControllerRef.current = null;
          }
        }
      }
    });

    return () => {
      controller.abort();

      if (activeControllerRef.current === controller) {
        activeControllerRef.current = null;
      }

      refreshInProgressRef.current = false;
    };
  }, [fetchOrdersData]);

  const handleSearchChange = (value: string) => {
    setLoading(true);
    setError(null);
    setSearch(value);
    setPage(1);
  };

  const handleStatusChange = (value: string) => {
    setLoading(true);
    setError(null);
    setStatus(value);
    setPage(1);
  };

  const handlePageChange = (newPage: number) => {
    if (
      loading ||
      newPage < 1 ||
      (pagination && newPage > pagination.totalPages)
    ) {
      return;
    }

    setLoading(true);
    setError(null);
    setPage(newPage);
  };

  return (
    <div className="space-y-7">
      {/* Page heading */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-sm text-stone-500">
            <ShoppingBag size={16} />
            <span>Manager Workspace</span>
            <span>/</span>
            <span className="font-medium text-stone-800">Orders</span>
          </div>

          <h2 className="mt-3 text-2xl font-bold text-stone-900">
            Order Management
          </h2>

          <p className="mt-1 text-sm text-stone-500">
            View, search and manage customer orders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshOrders()}
          disabled={loading}
          aria-busy={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </section>

      {/* Summary */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Total matching orders</p>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {pagination ? numberFormatter.format(pagination.totalOrders) : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Current page</p>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {pagination?.page ?? "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Total pages</p>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {pagination?.totalPages ?? "—"}
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <div className="grid gap-4 md:grid-cols-[1fr_240px]">
          <div>
            <label
              htmlFor="order-search"
              className="mb-2 block text-sm font-semibold text-stone-700"
            >
              Search orders
            </label>

            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              />

              <input
                id="order-search"
                type="text"
                value={search}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="Order number, customer, phone or product..."
                className="w-full rounded-xl border border-stone-200 py-3 pl-10 pr-10 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />

              {search && (
                <button
                  type="button"
                  onClick={() => handleSearchChange("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                >
                  <X size={17} />
                </button>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="order-status"
              className="mb-2 block text-sm font-semibold text-stone-700"
            >
              Filter by status
            </label>

            <select
              id="order-status"
              value={status}
              onChange={(event) => handleStatusChange(event.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-3 text-sm text-stone-700 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === "ALL" ? "All statuses" : formatStatus(option)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Error */}
      {error && (
        <section
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5"
        >
          <p className="font-semibold text-red-800">Unable to load orders</p>
          <p className="mt-1 text-sm text-red-700">{error}</p>

          <button
            type="button"
            onClick={() => void refreshOrders()}
            disabled={loading}
            className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Try again
          </button>
        </section>
      )}

      {/* Orders table */}
      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-stone-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-bold text-stone-900">Customer Orders</h3>
            <p className="mt-1 text-xs text-stone-500">
              Review order details and payment information.
            </p>
          </div>

          <span className="text-xs font-medium text-stone-400">
            {pagination
              ? `${numberFormatter.format(pagination.totalOrders)} matching orders`
              : "Loading orders"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-stone-50 text-xs text-stone-500">
              <tr>
                <th scope="col" className="px-5 py-4 font-semibold">
                  Order
                </th>
                <th scope="col" className="px-5 py-4 font-semibold">
                  Customer
                </th>
                <th scope="col" className="px-5 py-4 font-semibold">
                  Date
                </th>
                <th scope="col" className="px-5 py-4 font-semibold">
                  Items
                </th>
                <th scope="col" className="px-5 py-4 font-semibold">
                  Amount
                </th>
                <th scope="col" className="px-5 py-4 font-semibold">
                  Fulfillment
                </th>
                <th scope="col" className="px-5 py-4 font-semibold">
                  Order status
                </th>
                <th scope="col" className="px-5 py-4 font-semibold">
                  Payment
                </th>
                <th scope="col" className="px-5 py-4 text-right font-semibold">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-stone-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-5 py-16 text-center text-stone-400"
                  >
                    <RefreshCw
                      size={22}
                      className="mx-auto mb-3 animate-spin"
                    />
                    Loading customer orders...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-5 py-16 text-center text-stone-400"
                  >
                    Unable to display orders.
                  </td>
                </tr>
              ) : orders.length > 0 ? (
                orders.map((order) => {
                  const payment = order.payments[0];

                  return (
                    <tr key={order.id} className="transition hover:bg-stone-50">
                      <td className="whitespace-nowrap px-5 py-4">
                        <p className="font-semibold text-stone-800">
                          {order.orderNumber}
                        </p>
                        <p className="mt-1 text-xs text-stone-400">
                          {order.id.slice(0, 8)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="whitespace-nowrap font-medium text-stone-800">
                          {order.user.name}
                        </p>
                        <p className="mt-1 text-xs text-stone-400">
                          {order.user.email}
                        </p>
                        {order.user.phone && (
                          <p className="mt-1 text-xs text-stone-400">
                            {order.user.phone}
                          </p>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-stone-500">
                        {formatDate(order.createdAt)}
                      </td>

                      <td className="px-5 py-4 text-stone-600">
                        {order._count.items}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                        {formatCurrency(order.totalAmount)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs text-stone-600">
                        {order.fulfillmentType === "HOME_DELIVERY"
                          ? "Home delivery"
                          : "Store pickup"}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(order.status)}`}
                        >
                          {formatStatus(order.status)}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        {payment ? (
                          <div className="space-y-1">
                            <p className="text-xs font-medium text-stone-700">
                              {payment.method}
                            </p>
                            <span
                              className={`inline-block rounded-full px-2.5 py-1 text-[10px] font-semibold ${getPaymentStyle(payment.status)}`}
                            >
                              {formatStatus(payment.status)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-stone-400">
                            No payment
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/manager/orders/${order.id}`}
                          className="inline-flex items-center gap-2 rounded-lg bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 transition hover:bg-orange-100"
                        >
                          <Eye size={15} />
                          View
                        </Link>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="px-5 py-16 text-center">
                    <ShoppingBag size={32} className="mx-auto text-stone-300" />
                    <p className="mt-3 font-semibold text-stone-700">
                      No orders found
                    </p>
                    <p className="mt-1 text-sm text-stone-400">
                      Try changing your search or status filter.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col justify-between gap-4 border-t border-stone-100 p-5 sm:flex-row sm:items-center">
          <p className="text-xs text-stone-500">
            {pagination && pagination.totalOrders > 0
              ? `Page ${pagination.page} of ${pagination.totalPages} · ${numberFormatter.format(pagination.totalOrders)} orders`
              : "No orders to display"}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!pagination?.hasPreviousPage || loading}
              onClick={() => handlePageChange(page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Previous
            </button>

            <button
              type="button"
              disabled={!pagination?.hasNextPage || loading}
              onClick={() => handlePageChange(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
