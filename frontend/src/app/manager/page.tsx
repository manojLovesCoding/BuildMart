"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  ClipboardList,
  Package,
  RefreshCw,
  ShoppingBag,
  Users,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type DashboardStats = {
  totalOrders: number;
  pendingOrders: number;
  activeCustomers: number;
  activeProducts: number;
};

type RecentOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  fulfillmentType: string;
  totalAmount: number;
  paymentMethod: string | null;
  paymentStatus: string | null;
  createdAt: string;
};

type LowStockProduct = {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  minStock: number;
};

type DashboardResponse = {
  success: boolean;
  dashboard: {
    stats: DashboardStats;
    recentOrders: RecentOrder[];
    lowStockProducts: LowStockProduct[];
  };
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
});

const numberFormatter = new Intl.NumberFormat("en-IN");

const STAT_CARD_CONFIG = [
  {
    key: "totalOrders",
    title: "Total Orders",
    icon: ShoppingBag,
    iconClass: "bg-blue-100 text-blue-600",
    description: "All store orders",
  },
  {
    key: "pendingOrders",
    title: "Pending Orders",
    icon: ClipboardList,
    iconClass: "bg-orange-100 text-orange-600",
    description: "Orders requiring attention",
  },
  {
    key: "activeCustomers",
    title: "Active Customers",
    icon: Users,
    iconClass: "bg-green-100 text-green-600",
    description: "Registered active customers",
  },
  {
    key: "activeProducts",
    title: "Active Products",
    icon: Boxes,
    iconClass: "bg-purple-100 text-purple-600",
    description: "Available store products",
  },
] as const;

function formatCurrency(amount: number): string {
  return currencyFormatter.format(amount);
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

function getStatusClass(status: string): string {
  switch (status) {
    case "PLACED":
      return "bg-blue-100 text-blue-700";
    case "CONFIRMED":
      return "bg-indigo-100 text-indigo-700";
    case "PROCESSING":
      return "bg-yellow-100 text-yellow-700";
    case "PACKED":
      return "bg-orange-100 text-orange-700";
    case "SHIPPED":
      return "bg-purple-100 text-purple-700";
    case "READY_FOR_PICKUP":
      return "bg-cyan-100 text-cyan-700";
    case "DELIVERED":
    case "COLLECTED":
      return "bg-green-100 text-green-700";
    case "CANCELLED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

export default function ManagerDashboardPage() {
  const [dashboard, setDashboard] = useState<
    DashboardResponse["dashboard"] | null
  >(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeControllerRef = useRef<AbortController | null>(null);
  const requestInProgressRef = useRef(false);

  const fetchDashboardData = useCallback(
    async (signal?: AbortSignal): Promise<DashboardResponse> => {
      return apiRequest<DashboardResponse>("/manager/dashboard", {
        signal,
      });
    },
    [],
  );

  const refreshDashboard = useCallback(async (): Promise<void> => {
    if (requestInProgressRef.current) {
      return;
    }

    requestInProgressRef.current = true;

    const controller = new AbortController();
    activeControllerRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const response = await fetchDashboardData(controller.signal);

      if (!controller.signal.aborted) {
        setDashboard(response.dashboard);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err instanceof Error ? err.message : "Unable to load dashboard data.",
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        requestInProgressRef.current = false;

        if (activeControllerRef.current === controller) {
          activeControllerRef.current = null;
        }
      }
    }
  }, [fetchDashboardData]);

  useEffect(() => {
    const controller = new AbortController();

    activeControllerRef.current = controller;

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) {
        return;
      }

      requestInProgressRef.current = true;

      try {
        const response = await fetchDashboardData(controller.signal);

        if (!controller.signal.aborted) {
          setDashboard(response.dashboard);
          setError(null);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load dashboard data.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          requestInProgressRef.current = false;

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

      requestInProgressRef.current = false;
    };
  }, [fetchDashboardData]);

  const stats = dashboard?.stats;

  if (loading && !dashboard) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto h-8 w-8 animate-spin text-orange-600" />
          <p className="mt-3 text-sm text-gray-500">
            Loading manager dashboard...
          </p>
        </div>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-500" />

          <h2 className="mt-4 text-lg font-semibold text-gray-900">
            Unable to load dashboard
          </h2>

          <p className="mt-2 text-sm text-gray-600">{error}</p>

          <button
            type="button"
            onClick={() => void refreshDashboard()}
            disabled={loading}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Manager Dashboard
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Overview of store operations and daily activities.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshDashboard()}
          disabled={loading}
          aria-busy={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="overflow-hidden rounded-xl bg-gradient-to-r from-orange-600 to-orange-500 p-6 text-white shadow-sm">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-orange-100">
              <Activity className="h-5 w-5" />
              <span className="text-sm font-medium">Store Operations</span>
            </div>

            <h2 className="mt-2 text-xl font-bold">
              Welcome to your manager workspace
            </h2>

            <p className="mt-2 max-w-xl text-sm text-orange-50">
              Monitor orders, manage products and inventory, and keep store
              operations running smoothly.
            </p>
          </div>

          <Link
            href="/manager/orders"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-orange-700 transition hover:bg-orange-50"
          >
            View Orders
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAT_CARD_CONFIG.map((card) => {
          const Icon = card.icon;
          const value = stats?.[card.key] ?? 0;

          return (
            <div
              key={card.key}
              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">
                    {card.title}
                  </p>

                  <p className="mt-2 text-2xl font-bold text-gray-900">
                    {numberFormatter.format(value)}
                  </p>
                </div>

                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl ${card.iconClass}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
              </div>

              <p className="mt-3 text-xs text-gray-500">{card.description}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm xl:col-span-2">
          <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
            <div>
              <h2 className="font-semibold text-gray-900">Recent Orders</h2>
              <p className="mt-1 text-xs text-gray-500">
                Latest customer orders
              </p>
            </div>

            <Link
              href="/manager/orders"
              className="inline-flex items-center gap-1 text-sm font-medium text-orange-600 hover:text-orange-700"
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {dashboard?.recentOrders?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Order
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Customer
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Date
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Amount
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Status
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {dashboard.recentOrders.map((order) => (
                    <tr key={order.id} className="transition hover:bg-gray-50">
                      <td className="whitespace-nowrap px-5 py-4">
                        <Link
                          href={`/manager/orders/${order.id}`}
                          className="font-medium text-orange-600 hover:text-orange-700"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>

                      <td className="px-5 py-4 text-gray-700">
                        {order.customerName}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-gray-500">
                        {formatDate(order.createdAt)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-medium text-gray-900">
                        {formatCurrency(order.totalAmount)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusClass(order.status)}`}
                        >
                          {formatStatus(order.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <ShoppingBag className="mx-auto h-9 w-9 text-gray-300" />

              <p className="mt-3 text-sm font-medium text-gray-700">
                No recent orders
              </p>

              <p className="mt-1 text-xs text-gray-500">
                Customer orders will appear here.
              </p>
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
            <div>
              <h2 className="font-semibold text-gray-900">Low Stock Alerts</h2>
              <p className="mt-1 text-xs text-gray-500">
                Products requiring attention
              </p>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>

          {dashboard?.lowStockProducts?.length ? (
            <div className="divide-y divide-gray-100">
              {dashboard.lowStockProducts.map((product) => (
                <div key={product.productId} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-900">
                        {product.name}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        SKU: {product.sku}
                      </p>
                    </div>

                    <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                      Low stock
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-gray-500">Current stock</span>

                    <span className="font-semibold text-gray-900">
                      {product.quantity} {product.unit}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className="text-gray-500">Minimum stock</span>

                    <span className="text-gray-700">
                      {product.minStock} {product.unit}
                    </span>
                  </div>
                </div>
              ))}

              <div className="px-5 py-3">
                <Link
                  href="/manager/inventory"
                  className="inline-flex items-center gap-1 text-sm font-medium text-orange-600 hover:text-orange-700"
                >
                  Manage Inventory
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <Package className="mx-auto h-9 w-9 text-green-500" />

              <p className="mt-3 text-sm font-medium text-gray-700">
                Inventory looks good
              </p>

              <p className="mt-1 text-xs text-gray-500">
                No low-stock products found.
              </p>
            </div>
          )}
        </div>
      </div>

      {error && dashboard && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3"
        >
          <p className="text-sm text-red-700">{error}</p>

          <button
            type="button"
            onClick={() => void refreshDashboard()}
            disabled={loading}
            className="shrink-0 text-sm font-medium text-red-700 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
