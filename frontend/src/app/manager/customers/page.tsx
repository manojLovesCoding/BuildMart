"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Users,
  ShoppingBag,
  MapPin,
  Mail,
  Phone,
  ChevronLeft,
  ChevronRight,
  Eye,
  Power,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  totalOrders: number;
  totalAddresses: number;
  totalSpent: string | number;
};

type Pagination = {
  currentPage: number;
  limit: number;
  totalCustomers: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type CustomersResponse = {
  success: boolean;
  message: string;
  customers: Customer[];
  pagination: Pagination;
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

const formatPrice = (price: string | number): string => {
  const amount = Number(price);

  return Number.isFinite(amount) ? currencyFormatter.format(amount) : "—";
};

const formatDate = (date: string): string => {
  const parsedDate = new Date(date);

  return Number.isNaN(parsedDate.getTime())
    ? "—"
    : dateFormatter.format(parsedDate);
};

const INITIAL_PAGINATION: Pagination = {
  currentPage: 1,
  limit: ITEMS_PER_PAGE,
  totalCustomers: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export default function ManagerCustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState("NEWEST");

  const [pagination, setPagination] = useState<Pagination>(INITIAL_PAGINATION);

  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);

  const statusActionRef = useRef(false);
  const statusRequestRef = useRef<AbortController | null>(null);

  // Debounce search input to avoid sending a request for every keystroke.
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [search]);

  // Load customers and cancel outdated requests.
  useEffect(() => {
    const controller = new AbortController();

    const loadCustomers = async () => {
      try {
        setError("");

        const params = new URLSearchParams({
          page: String(pagination.currentPage),
          limit: String(ITEMS_PER_PAGE),
          status,
          sort,
        });

        if (debouncedSearch) {
          params.set("search", debouncedSearch);
        }

        const response = await apiRequest<CustomersResponse>(
          `/manager/customers?${params.toString()}`,
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        setCustomers(response.customers);
        setPagination(response.pagination);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load customers.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadCustomers();
      }
    });

    return () => controller.abort();
  }, [debouncedSearch, status, sort, pagination.currentPage, refreshKey]);

  // Cancel an active status request when the page unmounts.
  useEffect(() => {
    return () => {
      statusRequestRef.current?.abort();
    };
  }, []);

  const resetPage = () => {
    setLoading(true);
    setPagination((current) => ({
      ...current,
      currentPage: 1,
    }));
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    resetPage();
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    resetPage();
  };

  const handleSortChange = (value: string) => {
    setSort(value);
    resetPage();
  };

  const handlePageChange = (page: number) => {
    if (
      loading ||
      page < 1 ||
      page > pagination.totalPages ||
      page === pagination.currentPage
    ) {
      return;
    }

    setLoading(true);
    setPagination((current) => ({
      ...current,
      currentPage: page,
    }));
  };

  const handleRefresh = () => {
    if (loading) return;

    setLoading(true);
    setRefreshKey((current) => current + 1);
  };

  const handleToggleStatus = async (customer: Customer) => {
    if (statusActionRef.current) return;

    const action = customer.isActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${customer.name}"?`,
    );

    if (!confirmed) return;

    const controller = new AbortController();

    statusActionRef.current = true;
    statusRequestRef.current = controller;

    try {
      setActionError("");
      setStatusUpdatingId(customer.id);

      const response = await apiRequest<CustomerStatusResponse>(
        `/manager/customers/${customer.id}/status`,
        {
          method: "PATCH",
          signal: controller.signal,
          body: JSON.stringify({
            isActive: !customer.isActive,
          }),
        },
      );

      if (controller.signal.aborted) return;

      setCustomers((current) =>
        current.map((item) =>
          item.id === customer.id
            ? {
                ...item,
                isActive: response.customer.isActive,
              }
            : item,
        ),
      );
    } catch (err) {
      if (controller.signal.aborted) return;

      setActionError(
        err instanceof Error ? err.message : `Unable to ${action} customer.`,
      );
    } finally {
      if (!controller.signal.aborted) {
        setStatusUpdatingId(null);
      }

      statusActionRef.current = false;

      if (statusRequestRef.current === controller) {
        statusRequestRef.current = null;
      }
    }
  };

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setStatus("ALL");
    setSort("NEWEST");
    setLoading(true);

    setPagination((current) => ({
      ...current,
      currentPage: 1,
    }));
  };

  const hasFilters =
    search.trim() !== "" || status !== "ALL" || sort !== "NEWEST";

  const activeCustomers = customers.filter(
    (customer) => customer.isActive,
  ).length;

  const inactiveCustomers = customers.length - activeCustomers;

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Customers</h2>
          <p className="mt-1 text-sm text-stone-500">
            View and manage your BuildMart customers.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          aria-label="Refresh customers"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Customers Found</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {pagination.totalCustomers}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Users size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Active Customers</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {activeCustomers}
          </p>
          <p className="mt-1 text-xs text-stone-400">On the current page</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Inactive Customers</p>
          <p className="mt-2 text-2xl font-bold text-stone-600">
            {inactiveCustomers}
          </p>
          <p className="mt-1 text-xs text-stone-400">On the current page</p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-stone-900">Search and Filters</h3>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-sm font-medium text-orange-600 hover:text-orange-700"
            >
              <X size={15} />
              Clear filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search name, email or phone..."
              aria-label="Search customers by name, email or phone"
              className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <select
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            aria-label="Filter customers by status"
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="ALL">All Customers</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>

          <select
            value={sort}
            onChange={(event) => handleSortChange(event.target.value)}
            aria-label="Sort customers"
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="NEWEST">Newest First</option>
            <option value="OLDEST">Oldest First</option>
            <option value="NAME_ASC">Name: A to Z</option>
            <option value="NAME_DESC">Name: Z to A</option>
            <option value="ORDER_COUNT">Most Orders</option>
          </select>
        </div>
      </div>

      {/* Action error */}
      {actionError && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{actionError}</p>
          <button
            type="button"
            onClick={() => setActionError("")}
            aria-label="Dismiss error"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Customer table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-stone-900">Customer Directory</h3>
            <p className="mt-1 text-xs text-stone-500">
              {pagination.totalCustomers} customer
              {pagination.totalCustomers === 1 ? "" : "s"} found
            </p>
          </div>

          <p className="text-xs text-stone-500">
            Page {pagination.currentPage} of{" "}
            {Math.max(pagination.totalPages, 1)}
          </p>
        </div>

        {error && (
          <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-semibold">Unable to load customers</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="mt-3 font-semibold underline disabled:opacity-50"
            >
              Try again
            </button>
          </div>
        )}

        {!error && loading && (
          <div
            className="space-y-4 p-6"
            role="status"
            aria-label="Loading customers"
          >
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-16 animate-pulse rounded-xl bg-stone-100"
              />
            ))}
          </div>
        )}

        {!error && !loading && customers.length === 0 && (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
              <Users size={30} />
            </div>

            <h3 className="mt-4 font-semibold text-stone-900">
              No customers found
            </h3>

            <p className="mt-2 text-sm text-stone-500">
              {hasFilters
                ? "Try changing your search or filters."
                : "Customer accounts will appear here when they register."}
            </p>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 text-sm font-semibold text-orange-600 hover:text-orange-700"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {!error && !loading && customers.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left">
                <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Customer</th>
                    <th className="px-5 py-4 font-semibold">Contact</th>
                    <th className="px-5 py-4 font-semibold">Orders</th>
                    <th className="px-5 py-4 font-semibold">Addresses</th>
                    <th className="px-5 py-4 font-semibold">Total Spent</th>
                    <th className="px-5 py-4 font-semibold">Joined</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stone-100">
                  {customers.map((customer) => (
                    <tr
                      key={customer.id}
                      className="transition hover:bg-stone-50"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-700">
                            {customer.name.charAt(0).toUpperCase()}
                          </div>

                          <div className="min-w-0">
                            <p className="max-w-[190px] truncate text-sm font-semibold text-stone-900">
                              {customer.name}
                            </p>
                            <p className="mt-1 text-xs text-stone-400">
                              Customer
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="space-y-1.5">
                          <p className="flex items-center gap-2 text-xs text-stone-600">
                            <Mail
                              size={13}
                              className="shrink-0 text-stone-400"
                            />
                            {customer.email}
                          </p>

                          <p className="flex items-center gap-2 text-xs text-stone-600">
                            <Phone
                              size={13}
                              className="shrink-0 text-stone-400"
                            />
                            {customer.phone || "No phone number"}
                          </p>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <p className="flex items-center gap-2 text-sm font-semibold text-stone-800">
                          <ShoppingBag size={15} className="text-stone-400" />
                          {customer.totalOrders}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="flex items-center gap-2 text-sm font-medium text-stone-700">
                          <MapPin size={15} className="text-stone-400" />
                          {customer.totalAddresses}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-stone-900">
                          {formatPrice(customer.totalSpent)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm text-stone-600">
                          {formatDate(customer.createdAt)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            customer.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {customer.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/manager/customers/${customer.id}`}
                            title="View customer"
                            aria-label={`View ${customer.name}`}
                            className="rounded-lg border border-stone-200 p-2 text-stone-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
                          >
                            <Eye size={16} />
                          </Link>

                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(customer)}
                            disabled={statusUpdatingId !== null}
                            title={
                              customer.isActive
                                ? "Deactivate customer"
                                : "Activate customer"
                            }
                            aria-label={
                              customer.isActive
                                ? `Deactivate ${customer.name}`
                                : `Activate ${customer.name}`
                            }
                            className={`rounded-lg border p-2 transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              customer.isActive
                                ? "border-stone-200 text-stone-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                : "border-green-200 text-green-700 hover:bg-green-50"
                            }`}
                          >
                            {statusUpdatingId === customer.id ? (
                              <RefreshCw size={16} className="animate-spin" />
                            ) : (
                              <Power size={16} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col justify-between gap-3 border-t border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-sm text-stone-500">
                Showing {(pagination.currentPage - 1) * pagination.limit + 1} to{" "}
                {Math.min(
                  pagination.currentPage * pagination.limit,
                  pagination.totalCustomers,
                )}{" "}
                of {pagination.totalCustomers} customers
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.currentPage - 1)}
                  disabled={!pagination.hasPreviousPage || loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <span className="px-2 text-sm font-semibold text-stone-700">
                  {pagination.currentPage}
                </span>

                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.currentPage + 1)}
                  disabled={!pagination.hasNextPage || loading}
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
    </div>
  );
}
