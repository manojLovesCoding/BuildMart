"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Plus,
  Search,
  RefreshCw,
  Eye,
  ChevronLeft,
  ChevronRight,
  Package,
  Clock,
  CheckCircle2,
  XCircle,
  Truck,
  Filter,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type PurchaseStatus = "DRAFT" | "ORDERED" | "RECEIVED" | "CANCELLED";

type PurchaseSort =
  | "NEWEST"
  | "OLDEST"
  | "AMOUNT_ASC"
  | "AMOUNT_DESC"
  | "PURCHASE_NUMBER_ASC"
  | "PURCHASE_NUMBER_DESC";

type Purchase = {
  id: string;
  purchaseNumber: string;
  status: PurchaseStatus;
  totalAmount: string | number;
  notes: string | null;
  createdAt: string;
  supplier: {
    id: string;
    name: string;
    phone: string;
  };
  totalItems: number;
};

type PurchaseListResponse = {
  success: boolean;
  purchases: Purchase[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const statusOptions = [
  { value: "ALL", label: "All Statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "ORDERED", label: "Ordered" },
  { value: "RECEIVED", label: "Received" },
  { value: "CANCELLED", label: "Cancelled" },
];

const sortOptions = [
  { value: "NEWEST", label: "Newest First" },
  { value: "OLDEST", label: "Oldest First" },
  { value: "AMOUNT_DESC", label: "Highest Amount" },
  { value: "AMOUNT_ASC", label: "Lowest Amount" },
  { value: "PURCHASE_NUMBER_ASC", label: "Purchase Number A-Z" },
  { value: "PURCHASE_NUMBER_DESC", label: "Purchase Number Z-A" },
];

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

const formatCurrency = (amount: string | number) =>
  currencyFormatter.format(Number(amount));

const formatDate = (date: string) => {
  const parsedDate = new Date(date);

  return Number.isNaN(parsedDate.getTime())
    ? "—"
    : dateFormatter.format(parsedDate);
};

const getStatusStyle = (status: PurchaseStatus) => {
  switch (status) {
    case "DRAFT":
      return "bg-stone-100 text-stone-700";
    case "ORDERED":
      return "bg-blue-100 text-blue-700";
    case "RECEIVED":
      return "bg-green-100 text-green-700";
    case "CANCELLED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-stone-100 text-stone-700";
  }
};

const getStatusIcon = (status: PurchaseStatus) => {
  switch (status) {
    case "DRAFT":
      return <Clock size={14} />;
    case "ORDERED":
      return <Truck size={14} />;
    case "RECEIVED":
      return <CheckCircle2 size={14} />;
    case "CANCELLED":
      return <XCircle size={14} />;
  }
};

export default function ManagerPurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState<PurchaseSort>("NEWEST");

  const [page, setPage] = useState(1);
  const limit = 10;

  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const activeRequestRef = useRef<AbortController | null>(null);

  const loadPurchases = useCallback(
    async (signal?: AbortSignal) => {
      const controller = signal ? null : new AbortController();
      const requestSignal = signal ?? controller!.signal;

      if (controller) {
        activeRequestRef.current?.abort();
        activeRequestRef.current = controller;
      }

      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          search: search.trim(),
          status,
          sort,
          page: String(page),
          limit: String(limit),
        });

        const response = await apiRequest<PurchaseListResponse>(
          `/manager/purchases?${params.toString()}`,
          { signal: requestSignal },
        );

        if (requestSignal.aborted) return;

        setPurchases(response.purchases);
        setTotal(response.pagination.total);
        setTotalPages(response.pagination.totalPages);
      } catch (err) {
        if (requestSignal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load purchases.",
        );
      } finally {
        if (!requestSignal.aborted) {
          setLoading(false);
        }

        if (controller && activeRequestRef.current === controller) {
          activeRequestRef.current = null;
        }
      }
    },
    [search, status, sort, page],
  );

  useEffect(() => {
    const controller = new AbortController();

    const timeout = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        void loadPurchases(controller.signal);
      }
    }, 300);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [loadPurchases]);

  useEffect(() => {
    return () => {
      activeRequestRef.current?.abort();
    };
  }, []);

  const handleRefresh = () => {
    void loadPurchases();
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    setPage(1);
  };

  const handleSortChange = (value: string) => {
    setSort(value as PurchaseSort);
    setPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const startRecord = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRecord = Math.min(page * limit, total);

  const productsPerPage = purchases.reduce(
    (sum, purchase) => sum + purchase.totalItems,
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Purchases</h2>
          <p className="mt-1 text-sm text-stone-500">
            Manage supplier purchases and incoming stock.
          </p>
        </div>

        <Link
          href="/manager/purchases/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700"
        >
          <Plus size={18} />
          Create Purchase
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-stone-500">
                Matching Purchases
              </p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {loading ? "—" : total}
              </p>
            </div>
            <div className="rounded-xl bg-orange-100 p-3 text-orange-700">
              <ClipboardList size={22} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-stone-500">
                Products Per Page
              </p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {loading ? "—" : productsPerPage}
              </p>
            </div>
            <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
              <Package size={22} />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <Filter size={18} className="text-stone-500" />
          <h3 className="font-semibold text-stone-800">Search and Filters</h3>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search purchase or supplier..."
              aria-label="Search purchases or suppliers"
              className="w-full rounded-xl border border-stone-300 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <select
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            aria-label="Filter purchases by status"
            className="rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(event) => handleSortChange(event.target.value)}
            aria-label="Sort purchases"
            className="rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-100 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
          <button
            type="button"
            onClick={handleRefresh}
            className="ml-2 font-semibold underline"
          >
            Try again
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div>
            <h3 className="font-semibold text-stone-900">Purchase Records</h3>
            <p className="mt-1 text-xs text-stone-500">
              Supplier purchase history
            </p>
          </div>

          <span className="rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-medium text-stone-600">
            {total} records
          </span>
        </div>

        {loading ? (
          <div
            role="status"
            className="flex flex-col items-center justify-center py-16"
          >
            <RefreshCw size={28} className="animate-spin text-orange-600" />
            <p className="mt-3 text-sm text-stone-500">Loading purchases...</p>
          </div>
        ) : purchases.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <div className="rounded-2xl bg-stone-100 p-4 text-stone-400">
              <ClipboardList size={32} />
            </div>
            <h3 className="mt-4 font-semibold text-stone-800">
              No purchases found
            </h3>
            <p className="mt-1 max-w-sm text-sm text-stone-500">
              No purchase records match your search or selected filters.
            </p>
            <Link
              href="/manager/purchases/new"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
            >
              <Plus size={16} />
              Create Purchase
            </Link>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left">
                <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Purchase</th>
                    <th className="px-5 py-4 font-semibold">Supplier</th>
                    <th className="px-5 py-4 font-semibold">Items</th>
                    <th className="px-5 py-4 font-semibold">Total Amount</th>
                    <th className="px-5 py-4 font-semibold">Date</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stone-100">
                  {purchases.map((purchase) => (
                    <tr
                      key={purchase.id}
                      className="transition hover:bg-stone-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-stone-900">
                          {purchase.purchaseNumber}
                        </p>
                        <p className="mt-1 text-xs text-stone-400">
                          Purchase order
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-stone-800">
                          {purchase.supplier.name}
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          {purchase.supplier.phone}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 text-sm text-stone-700">
                          <Package size={15} className="text-stone-400" />
                          {purchase.totalItems}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-semibold text-stone-900">
                          {formatCurrency(purchase.totalAmount)}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm text-stone-600">
                        {formatDate(purchase.createdAt)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold ${getStatusStyle(
                            purchase.status,
                          )}`}
                        >
                          {getStatusIcon(purchase.status)}
                          {purchase.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/manager/purchases/${purchase.id}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-700 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700"
                        >
                          <Eye size={16} />
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-stone-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-stone-500">
                Showing{" "}
                <span className="font-semibold text-stone-800">
                  {startRecord}-{endRecord}
                </span>{" "}
                of <span className="font-semibold text-stone-800">{total}</span>{" "}
                purchases
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((current) => current - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <span className="px-2 text-sm text-stone-600">
                  {page} / {Math.max(totalPages, 1)}
                </span>

                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((current) => current + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
