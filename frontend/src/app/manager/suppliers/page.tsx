"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Plus,
  Search,
  RefreshCw,
  Truck,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Power,
  X,
  Mail,
  Phone,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type Supplier = {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  address: string | null;
  gstNumber: string | null;
  isActive: boolean;
  totalPurchases: number;
  _count?: {
    purchases: number;
  };
  createdAt: string;
  updatedAt: string;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type SuppliersResponse = {
  success: boolean;
  suppliers: Supplier[];
  pagination: Pagination;
};

type SupplierMutationResponse = {
  success: boolean;
  message: string;
  supplier: Supplier;
};

type SupplierForm = {
  name: string;
  email: string;
  phone: string;
  address: string;
  gstNumber: string;
};

const ITEMS_PER_PAGE = 10;

const EMPTY_FORM: SupplierForm = {
  name: "",
  email: "",
  phone: "",
  address: "",
  gstNumber: "",
};

export default function ManagerSuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState("NEWEST");
  const [currentPage, setCurrentPage] = useState(1);

  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: ITEMS_PER_PAGE,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

  const [form, setForm] = useState<SupplierForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false);
  const statusUpdatingRef = useRef(false);

  // Fetch suppliers and cancel outdated requests.
  useEffect(() => {
    const controller = new AbortController();

    const params = new URLSearchParams({
      page: String(currentPage),
      limit: String(ITEMS_PER_PAGE),
      status,
      sort,
    });

    if (search.trim()) {
      params.set("search", search.trim());
    }

    const loadSuppliers = async () => {
      try {
        const response = await apiRequest<SuppliersResponse>(
          `/manager/suppliers?${params.toString()}`,
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        setSuppliers(response.suppliers);
        setPagination(response.pagination);
        setError("");
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load suppliers.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    // Defer the initial request to avoid synchronous effect state updates.
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadSuppliers();
      }
    });

    return () => {
      controller.abort();
    };
  }, [search, status, sort, currentPage, refreshKey]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setCurrentPage(1);
    setLoading(true);
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    setCurrentPage(1);
    setLoading(true);
  };

  const handleSortChange = (value: string) => {
    setSort(value);
    setCurrentPage(1);
    setLoading(true);
  };

  const handleRefresh = () => {
    setLoading(true);
    setRefreshKey((current) => current + 1);
  };

  const handlePageChange = (page: number) => {
    if (page < 1 || page > pagination.totalPages || loading) return;

    setLoading(true);
    setCurrentPage(page);
  };

  const openCreateModal = () => {
    if (savingRef.current) return;

    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setModalOpen(true);
  };

  const openEditModal = (supplier: Supplier) => {
    if (savingRef.current) return;

    setEditingSupplier(supplier);

    setForm({
      name: supplier.name,
      email: supplier.email || "",
      phone: supplier.phone,
      address: supplier.address || "",
      gstNumber: supplier.gstNumber || "",
    });

    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (savingRef.current) return;

    setModalOpen(false);
    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setFormError("");
  };

  const handleFormChange = (field: keyof SupplierForm, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const validateForm = (): boolean => {
    const name = form.name.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();
    const address = form.address.trim();
    const gstNumber = form.gstNumber.trim().toUpperCase().replace(/\s+/g, "");

    if (!name) {
      setFormError("Supplier name is required.");
      return false;
    }

    if (name.length > 150) {
      setFormError("Supplier name cannot exceed 150 characters.");
      return false;
    }

    if (!phone) {
      setFormError("Supplier phone number is required.");
      return false;
    }

    if (phone.length < 7 || phone.length > 20) {
      setFormError("Phone number must contain between 7 and 20 characters.");
      return false;
    }

    if (email) {
      if (email.length > 254) {
        setFormError("Email cannot exceed 254 characters.");
        return false;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailRegex.test(email)) {
        setFormError("Please enter a valid email address.");
        return false;
      }
    }

    if (address.length > 1000) {
      setFormError("Address cannot exceed 1000 characters.");
      return false;
    }

    if (gstNumber && !/^[0-9A-Z]{15}$/.test(gstNumber)) {
      setFormError(
        "GST number must contain exactly 15 alphanumeric characters.",
      );
      return false;
    }

    return true;
  };

  const handleSaveSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (savingRef.current) return;

    setFormError("");
    setActionError("");
    setSuccessMessage("");

    if (!validateForm()) return;

    const payload = {
      name: form.name.trim(),
      email: form.email.trim().toLowerCase() || null,
      phone: form.phone.trim(),
      address: form.address.trim() || null,
      gstNumber:
        form.gstNumber.trim().toUpperCase().replace(/\s+/g, "") || null,
    };

    savingRef.current = true;
    setSaving(true);

    try {
      if (editingSupplier) {
        const response = await apiRequest<SupplierMutationResponse>(
          `/manager/suppliers/${editingSupplier.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          },
        );

        setSuccessMessage(response.message || "Supplier updated successfully.");
      } else {
        const response = await apiRequest<SupplierMutationResponse>(
          "/manager/suppliers",
          {
            method: "POST",
            body: JSON.stringify(payload),
          },
        );

        setSuccessMessage(response.message || "Supplier created successfully.");
      }

      setModalOpen(false);
      setEditingSupplier(null);
      setForm(EMPTY_FORM);
      setCurrentPage(1);
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to save supplier.",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleToggleStatus = async (supplier: Supplier) => {
    if (statusUpdatingRef.current) return;

    const action = supplier.isActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      supplier.isActive
        ? `Are you sure you want to deactivate "${supplier.name}"? This supplier will no longer be available for new purchases.`
        : `Are you sure you want to activate "${supplier.name}"?`,
    );

    if (!confirmed) return;

    statusUpdatingRef.current = true;
    setStatusUpdatingId(supplier.id);

    try {
      setActionError("");
      setSuccessMessage("");

      const response = await apiRequest<SupplierMutationResponse>(
        `/manager/suppliers/${supplier.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isActive: !supplier.isActive,
          }),
        },
      );

      setSuccessMessage(
        response.message || `Supplier ${action}d successfully.`,
      );

      setSuppliers((current) =>
        current.map((item) =>
          item.id === supplier.id
            ? {
                ...item,
                isActive: response.supplier.isActive,
              }
            : item,
        ),
      );

      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : `Unable to ${action} supplier.`,
      );
    } finally {
      statusUpdatingRef.current = false;
      setStatusUpdatingId(null);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setStatus("ALL");
    setSort("NEWEST");
    setCurrentPage(1);
    setLoading(true);
  };

  const hasFilters =
    search.trim() !== "" || status !== "ALL" || sort !== "NEWEST";

  const activeCount = suppliers.filter((supplier) => supplier.isActive).length;

  const inactiveCount = suppliers.filter(
    (supplier) => !supplier.isActive,
  ).length;

  const totalPurchases = suppliers.reduce(
    (total, supplier) =>
      total + (supplier.totalPurchases ?? supplier._count?.purchases ?? 0),
    0,
  );

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Suppliers</h2>
          <p className="mt-1 text-sm text-stone-500">
            Manage your BuildMart suppliers and supplier information.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
          >
            <Plus size={18} />
            Add Supplier
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Total Suppliers</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {pagination.total}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Truck size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Active Suppliers</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-stone-400">On the current page</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Inactive Suppliers</p>
          <p className="mt-2 text-2xl font-bold text-stone-600">
            {inactiveCount}
          </p>
          <p className="mt-1 text-xs text-stone-400">On the current page</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Purchases</p>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {totalPurchases}
          </p>
          <p className="mt-1 text-xs text-stone-400">
            Across suppliers on this page
          </p>
        </div>
      </div>

      {/* Search and filters */}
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
              placeholder="Search name, email, phone or GST..."
              aria-label="Search suppliers"
              className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <select
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            aria-label="Filter suppliers by status"
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="ALL">All Suppliers</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>

          <select
            value={sort}
            onChange={(event) => handleSortChange(event.target.value)}
            aria-label="Sort suppliers"
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="NEWEST">Newest First</option>
            <option value="OLDEST">Oldest First</option>
            <option value="NAME_ASC">Name: A to Z</option>
            <option value="NAME_DESC">Name: Z to A</option>
            <option value="PURCHASE_COUNT">Most Purchases</option>
          </select>
        </div>
      </div>

      {/* Success message */}
      {successMessage && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >
          <p>{successMessage}</p>
          <button
            type="button"
            onClick={() => setSuccessMessage("")}
            aria-label="Dismiss success message"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Action error */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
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

      {/* Supplier table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-stone-900">Supplier Directory</h3>
            <p className="mt-1 text-xs text-stone-500">
              {pagination.total} supplier
              {pagination.total === 1 ? "" : "s"} found
            </p>
          </div>

          <p className="text-xs text-stone-500">
            Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
          </p>
        </div>

        {error && (
          <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-semibold">Unable to load suppliers</p>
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
            aria-label="Loading suppliers"
          >
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-16 animate-pulse rounded-xl bg-stone-100"
              />
            ))}
          </div>
        )}

        {!error && !loading && suppliers.length === 0 && (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
              <Truck size={30} />
            </div>

            <h3 className="mt-4 font-semibold text-stone-900">
              No suppliers found
            </h3>

            <p className="mt-2 text-sm text-stone-500">
              {hasFilters
                ? "Try changing your search or filters."
                : "Start managing your suppliers by adding your first supplier."}
            </p>

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 text-sm font-semibold text-orange-600 hover:text-orange-700"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
              >
                <Plus size={17} />
                Add Supplier
              </button>
            )}
          </div>
        )}

        {!error && !loading && suppliers.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left">
                <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Supplier</th>
                    <th className="px-5 py-4 font-semibold">Contact</th>
                    <th className="px-5 py-4 font-semibold">GST Number</th>
                    <th className="px-5 py-4 font-semibold">Purchases</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stone-100">
                  {suppliers.map((supplier) => (
                    <tr
                      key={supplier.id}
                      className="transition hover:bg-stone-50"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                            <Truck size={21} />
                          </div>

                          <div className="min-w-0">
                            <p className="max-w-[220px] truncate text-sm font-semibold text-stone-900">
                              {supplier.name}
                            </p>

                            <p className="mt-1 max-w-[220px] truncate text-xs text-stone-500">
                              {supplier.address || "No address provided"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="space-y-1.5">
                          <p className="flex items-center gap-2 text-sm text-stone-700">
                            <Phone
                              size={14}
                              className="shrink-0 text-stone-400"
                            />
                            {supplier.phone}
                          </p>

                          <p className="flex items-center gap-2 text-xs text-stone-500">
                            <Mail
                              size={14}
                              className="shrink-0 text-stone-400"
                            />
                            {supplier.email || "No email"}
                          </p>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        {supplier.gstNumber ? (
                          <span className="rounded-md bg-stone-100 px-2 py-1 text-xs font-medium text-stone-600">
                            {supplier.gstNumber}
                          </span>
                        ) : (
                          <span className="text-xs text-stone-400">
                            Not provided
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-stone-800">
                          {supplier.totalPurchases ??
                            supplier._count?.purchases ??
                            0}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            supplier.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {supplier.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(supplier)}
                            disabled={saving || statusUpdatingId !== null}
                            title="Edit supplier"
                            aria-label={`Edit ${supplier.name}`}
                            className="rounded-lg border border-stone-200 p-2 text-stone-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(supplier)}
                            disabled={statusUpdatingId !== null || saving}
                            title={
                              supplier.isActive
                                ? "Deactivate supplier"
                                : "Activate supplier"
                            }
                            aria-label={
                              supplier.isActive
                                ? `Deactivate ${supplier.name}`
                                : `Activate ${supplier.name}`
                            }
                            className={`rounded-lg border p-2 transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              supplier.isActive
                                ? "border-stone-200 text-stone-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                : "border-green-200 text-green-700 hover:bg-green-50"
                            }`}
                          >
                            {statusUpdatingId === supplier.id ? (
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
                Showing {(pagination.page - 1) * pagination.limit + 1} to{" "}
                {Math.min(pagination.page * pagination.limit, pagination.total)}{" "}
                of {pagination.total} suppliers
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1 || loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <span className="px-2 text-sm font-semibold text-stone-700">
                  {pagination.page}
                </span>

                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page >= pagination.totalPages || loading}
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

      {/* Create / Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="supplier-modal-title"
            className="my-auto w-full max-w-xl rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-6 py-5">
              <div>
                <h3
                  id="supplier-modal-title"
                  className="text-lg font-bold text-stone-900"
                >
                  {editingSupplier ? "Edit Supplier" : "Create Supplier"}
                </h3>

                <p className="mt-1 text-sm text-stone-500">
                  {editingSupplier
                    ? "Update your supplier information."
                    : "Add a new supplier to your BuildMart directory."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close modal"
                className="rounded-lg p-2 text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier}>
              <fieldset disabled={saving} className="min-w-0">
                <div className="max-h-[65vh] space-y-4 overflow-y-auto px-6 py-5">
                  <div>
                    <label
                      htmlFor="supplier-name"
                      className="mb-1.5 block text-sm font-semibold text-stone-700"
                    >
                      Supplier Name *
                    </label>

                    <input
                      id="supplier-name"
                      type="text"
                      required
                      maxLength={150}
                      value={form.name}
                      onChange={(event) =>
                        handleFormChange("name", event.target.value)
                      }
                      placeholder="e.g. ABC Hardware Suppliers"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="supplier-phone"
                        className="mb-1.5 block text-sm font-semibold text-stone-700"
                      >
                        Phone Number *
                      </label>

                      <input
                        id="supplier-phone"
                        type="tel"
                        required
                        maxLength={20}
                        value={form.phone}
                        onChange={(event) =>
                          handleFormChange("phone", event.target.value)
                        }
                        placeholder="9876543210"
                        className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="supplier-email"
                        className="mb-1.5 block text-sm font-semibold text-stone-700"
                      >
                        Email Address
                      </label>

                      <input
                        id="supplier-email"
                        type="email"
                        maxLength={254}
                        value={form.email}
                        onChange={(event) =>
                          handleFormChange("email", event.target.value)
                        }
                        placeholder="supplier@example.com"
                        className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="supplier-gst"
                      className="mb-1.5 block text-sm font-semibold text-stone-700"
                    >
                      GST Number
                    </label>

                    <input
                      id="supplier-gst"
                      type="text"
                      maxLength={15}
                      value={form.gstNumber}
                      onChange={(event) =>
                        handleFormChange(
                          "gstNumber",
                          event.target.value.toUpperCase(),
                        )
                      }
                      placeholder="29ABCDE1234F1Z5"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm uppercase text-stone-800 outline-none transition placeholder:normal-case placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                    />

                    <p className="mt-1 text-xs text-stone-400">
                      Enter the 15-character GST identification number.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="supplier-address"
                      className="mb-1.5 block text-sm font-semibold text-stone-700"
                    >
                      Business Address
                    </label>

                    <textarea
                      id="supplier-address"
                      rows={3}
                      maxLength={1000}
                      value={form.address}
                      onChange={(event) =>
                        handleFormChange("address", event.target.value)
                      }
                      placeholder="Enter supplier business address..."
                      className="w-full resize-y rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                    />
                  </div>

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                    >
                      {formError}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-stone-200 px-6 py-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving && <RefreshCw size={16} className="animate-spin" />}

                    {saving
                      ? "Saving..."
                      : editingSupplier
                        ? "Save Changes"
                        : "Create Supplier"}
                  </button>
                </div>
              </fieldset>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
