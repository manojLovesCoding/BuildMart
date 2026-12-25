"use client";

import { useCallback, useEffect, useState } from "react";
import {
  IndianRupee,
  ShoppingCart,
  Users,
  Package,
  Clock,
  AlertTriangle,
  Eye,
  RefreshCw,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type DashboardStats = {
  totalOrders: number;
  totalCustomers: number;
  totalProducts: number;
  revenue: number;
};

type RecentOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  status: string;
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

const statCards = [
  {
    title: "Total Revenue",
    key: "revenue",
    icon: IndianRupee,
    iconStyle: "bg-orange-100 text-orange-700",
  },
  {
    title: "Total Orders",
    key: "totalOrders",
    icon: ShoppingCart,
    iconStyle: "bg-blue-100 text-blue-700",
  },
  {
    title: "Total Customers",
    key: "totalCustomers",
    icon: Users,
    iconStyle: "bg-purple-100 text-purple-700",
  },
  {
    title: "Total Products",
    key: "totalProducts",
    icon: Package,
    iconStyle: "bg-green-100 text-green-700",
  },
] as const;

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

function formatQuantity(quantity: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 3,
  }).format(quantity);
}

function getStatusStyle(status: string) {
  switch (status) {
    case "DELIVERED":
    case "COLLECTED":
      return "bg-green-100 text-green-700";

    case "PROCESSING":
    case "CONFIRMED":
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

export default function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState<
    DashboardResponse["dashboard"] | null
  >(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      setError("");

      const response = await apiRequest<DashboardResponse>("/admin/dashboard");

      setDashboard(response.dashboard);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load dashboard data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;

    const loadDashboard = async () => {
      try {
        const response =
          await apiRequest<DashboardResponse>("/admin/dashboard");

        if (isActive) {
          setDashboard(response.dashboard);
          setError(null);
        }
      } catch (err) {
        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load dashboard data.",
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    void loadDashboard();

    return () => {
      isActive = false;
    };
  }, []);

  const stats = dashboard?.stats;

  return (
    <div className="space-y-8">
      {/* Dashboard heading */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">
            Dashboard Overview
          </h2>

          <p className="mt-1 text-sm text-stone-500">
            Welcome to your BuildMart administration panel.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchDashboard()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </section>

      {/* Error state */}
      {error && (
        <section
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="font-semibold text-red-800">
                Unable to load dashboard
              </p>

              <p className="mt-1 text-sm text-red-700">{error}</p>
            </div>

            <button
              type="button"
              onClick={() => void fetchDashboard()}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700"
            >
              Try again
            </button>
          </div>
        </section>
      )}

      {/* Statistics */}
      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;

          let value = "—";

          if (stats) {
            if (stat.key === "revenue") {
              value = formatCurrency(stats.revenue);
            } else {
              value = stats[stat.key].toLocaleString("en-IN");
            }
          }

          return (
            <div
              key={stat.title}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${stat.iconStyle}`}
                >
                  <Icon size={21} />
                </div>

                {loading && (
                  <div className="h-4 w-4 animate-pulse rounded-full bg-stone-200" />
                )}
              </div>

              <p className="mt-5 text-sm text-stone-500">{stat.title}</p>

              <h3 className="mt-1 text-2xl font-bold text-stone-900">
                {value}
              </h3>

              <p className="mt-2 text-xs text-stone-400">Live database data</p>
            </div>
          );
        })}
      </section>

      {/* Recent orders and low stock */}
      <section className="grid gap-6 xl:grid-cols-3">
        {/* Recent orders */}
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white xl:col-span-2">
          <div className="flex items-center justify-between border-b border-stone-100 p-5">
            <div>
              <h3 className="font-bold text-stone-900">Recent Orders</h3>

              <p className="mt-1 text-xs text-stone-500">
                Latest customer orders from BuildMart
              </p>
            </div>

            <span className="flex items-center gap-1 text-xs font-medium text-stone-400">
              <Clock size={14} />
              Latest 5
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-stone-50 text-xs text-stone-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Order</th>
                  <th className="px-5 py-4 font-semibold">Customer</th>
                  <th className="px-5 py-4 font-semibold">Date</th>
                  <th className="px-5 py-4 font-semibold">Amount</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-stone-400"
                    >
                      Loading recent orders...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-stone-400"
                    >
                      Unable to load orders.
                    </td>
                  </tr>
                ) : dashboard?.recentOrders.length ? (
                  dashboard.recentOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                        {order.orderNumber}
                      </td>

                      <td className="px-5 py-4">
                        <p className="whitespace-nowrap font-medium text-stone-700">
                          {order.customerName}
                        </p>

                        <p className="mt-1 text-xs text-stone-400">
                          {order.customerEmail}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-stone-500">
                        {formatDate(order.createdAt)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-stone-800">
                        {formatCurrency(order.totalAmount)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(order.status)}`}
                        >
                          {order.status.replaceAll("_", " ")}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-stone-400"
                    >
                      No orders found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-center border-t border-stone-100 p-4 text-xs text-stone-400">
            Showing the five most recent orders.
          </div>
        </div>

        {/* Low stock */}
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
          <div className="flex items-center gap-3 border-b border-stone-100 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <AlertTriangle size={20} />
            </div>

            <div>
              <h3 className="font-bold text-stone-900">Low Stock Alerts</h3>

              <p className="text-xs text-stone-500">
                Products at or below minimum stock
              </p>
            </div>
          </div>

          <div className="divide-y divide-stone-100">
            {loading ? (
              <div className="p-6 text-center text-sm text-stone-400">
                Loading inventory...
              </div>
            ) : error ? (
              <div className="p-6 text-center text-sm text-stone-400">
                Unable to load inventory.
              </div>
            ) : dashboard?.lowStockProducts.length ? (
              dashboard.lowStockProducts.map((product) => {
                const percentage =
                  product.minStock > 0
                    ? Math.min((product.quantity / product.minStock) * 100, 100)
                    : 0;

                return (
                  <div key={product.productId} className="p-5">
                    <p className="text-sm font-semibold text-stone-800">
                      {product.name}
                    </p>

                    <p className="mt-1 text-xs text-stone-400">
                      SKU: {product.sku}
                    </p>

                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-xs text-stone-500">
                        Current stock
                      </span>

                      <span className="text-sm font-bold text-red-600">
                        {formatQuantity(product.quantity)} {product.unit}
                      </span>
                    </div>

                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-red-500"
                        style={{
                          width: `${percentage}%`,
                        }}
                      />
                    </div>

                    <p className="mt-2 text-xs text-stone-400">
                      Minimum stock: {formatQuantity(product.minStock)}{" "}
                      {product.unit}
                    </p>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center">
                <Package size={30} className="mx-auto text-green-600" />

                <p className="mt-3 text-sm font-semibold text-stone-700">
                  Inventory looks good!
                </p>

                <p className="mt-1 text-xs text-stone-400">
                  No low-stock products found.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Admin banner */}
      <section className="rounded-2xl bg-stone-950 p-6 text-white sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-orange-400">
              BUILDMART ADMINISTRATION
            </p>

            <h3 className="mt-2 text-xl font-bold">
              Your business, all in one place.
            </h3>

            <p className="mt-2 max-w-xl text-sm leading-6 text-stone-400">
              Manage products, monitor inventory, process orders and understand
              your business performance from one dashboard.
            </p>
          </div>

          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-orange-600">
            <Eye size={27} />
          </div>
        </div>
      </section>
    </div>
  );
}
