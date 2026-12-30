"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Search,
  RefreshCw,
  Warehouse,
  Package,
  AlertTriangle,
  CircleAlert,
  ChevronLeft,
  ChevronRight,
  X,
  Plus,
  Minus,
  History,
  Settings2,
  ArrowDownCircle,
  ArrowUpCircle,
  Clock,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type NumericValue = number | string;

type InventoryItem = {
  id: string;
  productId: string;
  quantity: NumericValue;
  minStock: NumericValue;
  updatedAt: string;
  product: {
    id: string;
    name: string;
    sku: string;
    brand: string | null;
    unit: string;
    price: NumericValue;
    isActive: boolean;
    category: {
      name: string;
    } | null;
  };
};

type InventorySummary = {
  totalProducts: number;
  totalInventoryRecords: number;
  totalStockQuantity: NumericValue;
  totalMinimumStock: NumericValue;
  lowStockCount: number;
  outOfStockCount: number;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type InventoryListResponse = {
  success: boolean;
  message: string;
  inventory: InventoryItem[];
  pagination: Pagination;
};

type SummaryResponse = {
  success: boolean;
  summary: InventorySummary;
};

type InventoryDetailResponse = {
  success: boolean;
  inventory: InventoryItem;
};

type StockMovement = {
  id: string;
  productId: string;
  type: string;
  quantity: NumericValue;
  reference: string | null;
  notes: string | null;
  createdAt: string;
};

type MovementsResponse = {
  success: boolean;
  movements: StockMovement[];
  pagination: Pagination;
};

type ActionResponse = {
  success: boolean;
  message: string;
  inventory: InventoryItem;
};

type ModalMode = "history" | "adjust" | "minimum" | null;

const ITEMS_PER_PAGE = 10;

const INITIAL_MOVEMENT_PAGINATION: Pagination = {
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 1,
};

const STOCK_STATUSES = [
  { value: "ALL", label: "All Stock" },
  { value: "IN_STOCK", label: "In Stock" },
  { value: "LOW_STOCK", label: "Low Stock" },
  { value: "OUT_OF_STOCK", label: "Out of Stock" },
];

const SORT_OPTIONS = [
  { value: "NAME_ASC", label: "Name: A to Z" },
  { value: "NAME_DESC", label: "Name: Z to A" },
  { value: "QUANTITY_ASC", label: "Quantity: Low to High" },
  { value: "QUANTITY_DESC", label: "Quantity: High to Low" },
];

const quantityFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 3,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const formatQuantity = (value: NumericValue) => {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "—";
  }

  return quantityFormatter.format(amount);
};

const formatUnit = (unit: string) => unit.replaceAll("_", " ");

const formatDate = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return dateFormatter.format(date);
};

const getStockStatus = (item: InventoryItem) => {
  const quantity = Number(item.quantity);
  const minStock = Number(item.minStock);

  if (quantity <= 0) {
    return {
      label: "Out of stock",
      className: "bg-red-50 text-red-700",
    };
  }

  if (quantity <= minStock) {
    return {
      label: "Low stock",
      className: "bg-amber-50 text-amber-700",
    };
  }

  return {
    label: "In stock",
    className: "bg-green-50 text-green-700",
  };
};

const getMovementLabel = (type: string) => {
  const labels: Record<string, string> = {
    PURCHASE: "Purchase",
    SALE: "Sale",
    RETURN: "Return",
    ADJUSTMENT_IN: "Stock Increased",
    ADJUSTMENT_OUT: "Stock Decreased",
  };

  return labels[type] || type.replaceAll("_", " ");
};

export default function ManagerInventoryPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [summary, setSummary] = useState<InventorySummary | null>(null);

  const [search, setSearch] = useState("");
  const [stockStatus, setStockStatus] = useState("ALL");
  const [sort, setSort] = useState("NAME_ASC");

  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: ITEMS_PER_PAGE,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [error, setError] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [movementPagination, setMovementPagination] = useState<Pagination>(
    INITIAL_MOVEMENT_PAGINATION,
  );

  const [adjustmentType, setAdjustmentType] = useState<
    "ADJUSTMENT_IN" | "ADJUSTMENT_OUT"
  >("ADJUSTMENT_IN");
  const [adjustmentQuantity, setAdjustmentQuantity] = useState("");
  const [adjustmentNotes, setAdjustmentNotes] = useState("");
  const [minimumStock, setMinimumStock] = useState("");

  const [actionLoading, setActionLoading] = useState(false);

  const detailControllerRef = useRef<AbortController | null>(null);
  const movementControllerRef = useRef<AbortController | null>(null);
  const actionInProgressRef = useRef(false);

  const fetchInventory = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(pagination.page),
          limit: String(ITEMS_PER_PAGE),
          stockStatus,
          sort,
        });

        if (search.trim()) {
          params.set("search", search.trim());
        }

        const response = await apiRequest<InventoryListResponse>(
          `/manager/inventory?${params.toString()}`,
          { signal },
        );

        if (signal?.aborted) return;

        setInventory(response.inventory);
        setPagination(response.pagination);
      } catch (err) {
        if (signal?.aborted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load inventory.",
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [pagination.page, search, sort, stockStatus],
  );

  const fetchSummary = useCallback(async (signal?: AbortSignal) => {
    setSummaryLoading(true);
    setSummaryError("");

    try {
      const response = await apiRequest<SummaryResponse>(
        "/manager/inventory/summary",
        { signal },
      );

      if (signal?.aborted) return;

      setSummary(response.summary);
    } catch (err) {
      if (signal?.aborted) return;

      setSummaryError(
        err instanceof Error
          ? err.message
          : "Unable to load inventory summary.",
      );
    } finally {
      if (!signal?.aborted) {
        setSummaryLoading(false);
      }
    }
  }, []);

  // Load inventory list.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void fetchInventory(controller.signal);
      }
    });

    return () => controller.abort();
  }, [fetchInventory, refreshKey]);

  // Load inventory summary.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void fetchSummary(controller.signal);
      }
    });

    return () => controller.abort();
  }, [fetchSummary, refreshKey]);

  // Cancel outstanding modal requests when the page unmounts.
  useEffect(() => {
    return () => {
      detailControllerRef.current?.abort();
      movementControllerRef.current?.abort();
    };
  }, []);

  const handleRefresh = () => {
    setRefreshKey((current) => current + 1);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleStatusChange = (value: string) => {
    setStockStatus(value);
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleSortChange = (value: string) => {
    setSort(value);
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleClearFilters = () => {
    setSearch("");
    setStockStatus("ALL");
    setSort("NAME_ASC");
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const hasFilters =
    search.trim() !== "" || stockStatus !== "ALL" || sort !== "NAME_ASC";

  const handleOpenHistory = async (item: InventoryItem) => {
    detailControllerRef.current?.abort();
    movementControllerRef.current?.abort();

    const detailController = new AbortController();
    const movementController = new AbortController();

    detailControllerRef.current = detailController;
    movementControllerRef.current = movementController;

    setSelectedItem(item);
    setModalMode("history");
    setMovements([]);
    setMovementPagination(INITIAL_MOVEMENT_PAGINATION);
    setDetailLoading(true);
    setMovementsLoading(true);
    setActionError("");

    try {
      const [detailResponse, movementsResponse] = await Promise.all([
        apiRequest<InventoryDetailResponse>(
          `/manager/inventory/${item.productId}`,
          { signal: detailController.signal },
        ),
        apiRequest<MovementsResponse>(
          `/manager/inventory/${item.productId}/movements?page=1&limit=10`,
          { signal: movementController.signal },
        ),
      ]);

      if (
        detailController.signal.aborted ||
        movementController.signal.aborted
      ) {
        return;
      }

      setSelectedItem(detailResponse.inventory);
      setMovements(movementsResponse.movements);
      setMovementPagination(movementsResponse.pagination);
    } catch (err) {
      if (
        detailController.signal.aborted ||
        movementController.signal.aborted
      ) {
        return;
      }

      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to load inventory history.",
      );
    } finally {
      if (!detailController.signal.aborted) {
        setDetailLoading(false);
      }

      if (!movementController.signal.aborted) {
        setMovementsLoading(false);
      }
    }
  };

  const handleMovementPageChange = async (page: number) => {
    if (!selectedItem || movementsLoading) return;

    movementControllerRef.current?.abort();

    const controller = new AbortController();
    movementControllerRef.current = controller;

    const productId = selectedItem.productId;

    setMovementsLoading(true);
    setActionError("");

    try {
      const response = await apiRequest<MovementsResponse>(
        `/manager/inventory/${productId}/movements?page=${page}&limit=10`,
        { signal: controller.signal },
      );

      if (controller.signal.aborted) return;

      setMovements(response.movements);
      setMovementPagination(response.pagination);
    } catch (err) {
      if (controller.signal.aborted) return;

      setActionError(
        err instanceof Error ? err.message : "Unable to load stock movements.",
      );
    } finally {
      if (!controller.signal.aborted) {
        setMovementsLoading(false);
      }
    }
  };

  const handleOpenAdjustment = (item: InventoryItem) => {
    detailControllerRef.current?.abort();
    movementControllerRef.current?.abort();

    setSelectedItem(item);
    setAdjustmentType("ADJUSTMENT_IN");
    setAdjustmentQuantity("");
    setAdjustmentNotes("");
    setActionError("");
    setActionSuccess("");
    setModalMode("adjust");
  };

  const handleOpenMinimumStock = (item: InventoryItem) => {
    detailControllerRef.current?.abort();
    movementControllerRef.current?.abort();

    setSelectedItem(item);
    setMinimumStock(String(item.minStock));
    setActionError("");
    setActionSuccess("");
    setModalMode("minimum");
  };

  const handleAdjustStock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedItem || actionInProgressRef.current) return;

    const quantity = Number(adjustmentQuantity);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setActionError("Enter a valid quantity greater than zero.");
      return;
    }

    if (!adjustmentNotes.trim() || adjustmentNotes.trim().length < 5) {
      setActionError("Please provide a reason of at least 5 characters.");
      return;
    }

    actionInProgressRef.current = true;

    try {
      setActionLoading(true);
      setActionError("");
      setActionSuccess("");

      const response = await apiRequest<ActionResponse>(
        `/manager/inventory/${selectedItem.productId}/adjust`,
        {
          method: "PATCH",
          body: JSON.stringify({
            type: adjustmentType,
            quantity,
            notes: adjustmentNotes.trim(),
          }),
        },
      );

      setActionSuccess(response.message);
      setSelectedItem(response.inventory);
      setRefreshKey((current) => current + 1);
      setModalMode(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Unable to adjust stock.",
      );
    } finally {
      actionInProgressRef.current = false;
      setActionLoading(false);
    }
  };

  const handleUpdateMinimumStock = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!selectedItem || actionInProgressRef.current) return;

    const value = Number(minimumStock);

    if (!Number.isFinite(value) || value < 0) {
      setActionError("Enter a valid minimum stock quantity.");
      return;
    }

    actionInProgressRef.current = true;

    try {
      setActionLoading(true);
      setActionError("");
      setActionSuccess("");

      const response = await apiRequest<ActionResponse>(
        `/manager/inventory/${selectedItem.productId}/min-stock`,
        {
          method: "PATCH",
          body: JSON.stringify({
            minStock: value,
          }),
        },
      );

      setActionSuccess(response.message);
      setSelectedItem(response.inventory);
      setRefreshKey((current) => current + 1);
      setModalMode(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Unable to update minimum stock.",
      );
    } finally {
      actionInProgressRef.current = false;
      setActionLoading(false);
    }
  };

  const closeModal = () => {
    if (actionLoading) return;

    detailControllerRef.current?.abort();
    movementControllerRef.current?.abort();

    detailControllerRef.current = null;
    movementControllerRef.current = null;

    setModalMode(null);
    setSelectedItem(null);
    setMovements([]);
    setDetailLoading(false);
    setMovementsLoading(false);
    setActionError("");
    setActionSuccess("");
  };

  const handlePageChange = (page: number) => {
    setPagination((current) => ({
      ...current,
      page,
    }));
  };

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">
            Inventory Management
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Monitor stock levels, review stock movements, and manage inventory
            adjustments.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || summaryLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={loading || summaryLoading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Products Tracked</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {summaryLoading ? "—" : (summary?.totalProducts ?? 0)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Package size={23} />
            </div>
          </div>
          <p className="mt-2 text-xs text-stone-400">
            Products with inventory records
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Total Stock Quantity</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {summaryLoading
                  ? "—"
                  : formatQuantity(summary?.totalStockQuantity ?? 0)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Warehouse size={23} />
            </div>
          </div>
          <p className="mt-2 text-xs text-stone-400">
            Combined inventory quantity
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Low Stock</p>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {summaryLoading ? "—" : (summary?.lowStockCount ?? 0)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle size={23} />
            </div>
          </div>
          <p className="mt-2 text-xs text-stone-400">
            At or below minimum stock
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Out of Stock</p>
              <p className="mt-2 text-2xl font-bold text-red-700">
                {summaryLoading ? "—" : (summary?.outOfStockCount ?? 0)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <CircleAlert size={23} />
            </div>
          </div>
          <p className="mt-2 text-xs text-stone-400">
            Products with zero quantity
          </p>
        </div>
      </div>

      {summaryError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
        >
          <p>Unable to load inventory summary: {summaryError}</p>
          <button
            type="button"
            onClick={handleRefresh}
            className="mt-2 font-semibold underline"
          >
            Try again
          </button>
        </div>
      )}

      {/* Stock alerts */}
      {!summaryLoading &&
        summary &&
        (summary.lowStockCount > 0 || summary.outOfStockCount > 0) && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle
                size={21}
                className="mt-0.5 shrink-0 text-amber-600"
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-amber-900">
                  Inventory attention required
                </h3>
                <p className="mt-1 text-sm text-amber-800">
                  {summary.outOfStockCount > 0 && (
                    <>
                      {summary.outOfStockCount} product
                      {summary.outOfStockCount === 1 ? "" : "s"} out of stock
                    </>
                  )}
                  {summary.outOfStockCount > 0 &&
                    summary.lowStockCount > 0 &&
                    " and "}
                  {summary.lowStockCount > 0 && (
                    <>
                      {summary.lowStockCount} product
                      {summary.lowStockCount === 1 ? "" : "s"} at low stock
                    </>
                  )}
                  . Review the affected products and update stock as needed.
                </p>

                <button
                  type="button"
                  onClick={() => handleStatusChange("LOW_STOCK")}
                  className="mt-3 text-sm font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700"
                >
                  View low-stock products
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Filters */}
      <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="font-semibold text-stone-900">Search and Filters</h3>

          {hasFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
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
              placeholder="Search product name or SKU..."
              aria-label="Search product name or SKU"
              className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <select
            value={stockStatus}
            onChange={(event) => handleStatusChange(event.target.value)}
            aria-label="Filter by stock status"
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            {STOCK_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(event) => handleSortChange(event.target.value)}
            aria-label="Sort inventory"
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Action feedback */}
      {actionSuccess && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          <p>{actionSuccess}</p>
          <button
            type="button"
            onClick={() => setActionSuccess("")}
            aria-label="Dismiss success message"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {actionError && !modalMode && (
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

      {/* Inventory table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-stone-900">Inventory Records</h3>
            <p className="mt-1 text-xs text-stone-500">
              {pagination.total} inventory record
              {pagination.total === 1 ? "" : "s"} found
            </p>
          </div>

          <p className="text-xs text-stone-500">
            Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <p className="font-semibold">Unable to load inventory</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-3 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        {!error && loading && (
          <div
            className="space-y-4 p-6"
            role="status"
            aria-label="Loading inventory"
          >
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-14 animate-pulse rounded-xl bg-stone-100"
              />
            ))}
          </div>
        )}

        {!error && !loading && inventory.length === 0 && (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
              <Warehouse size={30} />
            </div>
            <h3 className="mt-4 font-semibold text-stone-900">
              No inventory records found
            </h3>
            <p className="mt-2 text-sm text-stone-500">
              {hasFilters
                ? "Try changing your search or filters."
                : "Inventory records will appear here when products are added."}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-4 text-sm font-semibold text-orange-600 hover:text-orange-700"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {!error && !loading && inventory.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left">
                <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Product</th>
                    <th className="px-5 py-4 font-semibold">Category</th>
                    <th className="px-5 py-4 font-semibold">Available Stock</th>
                    <th className="px-5 py-4 font-semibold">Minimum Stock</th>
                    <th className="px-5 py-4 font-semibold">Stock Status</th>
                    <th className="px-5 py-4 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stone-100">
                  {inventory.map((item) => {
                    const status = getStockStatus(item);

                    return (
                      <tr
                        key={item.id}
                        className="transition hover:bg-stone-50"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                              <Package size={21} />
                            </div>

                            <div className="min-w-0">
                              <p className="max-w-[250px] truncate text-sm font-semibold text-stone-900">
                                {item.product.name}
                              </p>
                              <p className="mt-1 text-xs text-stone-500">
                                SKU: {item.product.sku}
                              </p>
                              {item.product.brand && (
                                <p className="mt-0.5 text-xs text-stone-400">
                                  {item.product.brand}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-sm font-medium text-stone-700">
                            {item.product.category?.name || "Uncategorized"}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-sm font-bold text-stone-900">
                            {formatQuantity(item.quantity)}
                          </p>
                          <p className="mt-1 text-xs text-stone-500">
                            {formatUnit(item.product.unit)}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-sm font-semibold text-stone-700">
                            {formatQuantity(item.minStock)}
                          </p>
                          <p className="mt-1 text-xs text-stone-500">
                            {formatUnit(item.product.unit)}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}
                          >
                            {status.label}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => void handleOpenHistory(item)}
                              title="View stock history"
                              aria-label={`View stock history for ${item.product.name}`}
                              className="rounded-lg border border-stone-200 p-2 text-stone-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                            >
                              <History size={16} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenMinimumStock(item)}
                              title="Update minimum stock"
                              aria-label={`Update minimum stock for ${item.product.name}`}
                              className="rounded-lg border border-stone-200 p-2 text-stone-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Settings2 size={16} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenAdjustment(item)}
                              title="Adjust stock"
                              aria-label={`Adjust stock for ${item.product.name}`}
                              className="rounded-lg border border-orange-200 bg-orange-50 p-2 text-orange-700 transition hover:bg-orange-100"
                            >
                              <Plus size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col justify-between gap-3 border-t border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-sm text-stone-500">
                Showing {(pagination.page - 1) * pagination.limit + 1} to{" "}
                {Math.min(pagination.page * pagination.limit, pagination.total)}{" "}
                of {pagination.total} records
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

      {/* Inventory modal */}
      {modalMode && selectedItem && (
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
            aria-labelledby="inventory-modal-title"
            className="my-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-stone-200 bg-white px-5 py-4 sm:px-6">
              <div>
                <h3
                  id="inventory-modal-title"
                  className="text-lg font-bold text-stone-900"
                >
                  {modalMode === "history"
                    ? "Stock Movement History"
                    : modalMode === "adjust"
                      ? "Adjust Stock"
                      : "Update Minimum Stock"}
                </h3>
                <p className="mt-1 text-sm text-stone-500">
                  {selectedItem.product.name} · SKU: {selectedItem.product.sku}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={actionLoading}
                aria-label="Close modal"
                className="rounded-lg p-2 text-stone-500 transition hover:bg-stone-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {/* Selected product stock details */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-stone-50 p-4">
                  <p className="text-xs text-stone-500">Current Stock</p>
                  <p className="mt-1 text-xl font-bold text-stone-900">
                    {formatQuantity(selectedItem.quantity)}
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    {formatUnit(selectedItem.product.unit)}
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50 p-4">
                  <p className="text-xs text-stone-500">Minimum Stock</p>
                  <p className="mt-1 text-xl font-bold text-stone-900">
                    {formatQuantity(selectedItem.minStock)}
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    {formatUnit(selectedItem.product.unit)}
                  </p>
                </div>
              </div>

              {actionError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {actionError}
                </div>
              )}

              {/* Stock adjustment form */}
              {modalMode === "adjust" && (
                <form onSubmit={handleAdjustStock} className="space-y-4">
                  <fieldset disabled={actionLoading} className="space-y-4">
                    <div>
                      <label className="mb-2 block text-sm font-semibold text-stone-700">
                        Adjustment Type
                      </label>

                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setAdjustmentType("ADJUSTMENT_IN")}
                          aria-pressed={adjustmentType === "ADJUSTMENT_IN"}
                          className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                            adjustmentType === "ADJUSTMENT_IN"
                              ? "border-green-300 bg-green-50 text-green-700 ring-2 ring-green-100"
                              : "border-stone-200 text-stone-600 hover:bg-stone-50"
                          }`}
                        >
                          <ArrowUpCircle size={18} />
                          Increase Stock
                        </button>

                        <button
                          type="button"
                          onClick={() => setAdjustmentType("ADJUSTMENT_OUT")}
                          aria-pressed={adjustmentType === "ADJUSTMENT_OUT"}
                          className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                            adjustmentType === "ADJUSTMENT_OUT"
                              ? "border-red-300 bg-red-50 text-red-700 ring-2 ring-red-100"
                              : "border-stone-200 text-stone-600 hover:bg-stone-50"
                          }`}
                        >
                          <ArrowDownCircle size={18} />
                          Decrease Stock
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="adjustmentQuantity"
                        className="mb-2 block text-sm font-semibold text-stone-700"
                      >
                        Quantity ({formatUnit(selectedItem.product.unit)})
                      </label>
                      <input
                        id="adjustmentQuantity"
                        type="number"
                        min="0.001"
                        step="0.001"
                        required
                        value={adjustmentQuantity}
                        onChange={(event) =>
                          setAdjustmentQuantity(event.target.value)
                        }
                        placeholder="Enter quantity"
                        className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adjustmentNotes"
                        className="mb-2 block text-sm font-semibold text-stone-700"
                      >
                        Reason / Notes
                      </label>
                      <textarea
                        id="adjustmentNotes"
                        required
                        minLength={5}
                        maxLength={500}
                        rows={3}
                        value={adjustmentNotes}
                        onChange={(event) =>
                          setAdjustmentNotes(event.target.value)
                        }
                        placeholder="Explain why this stock adjustment is required..."
                        className="w-full resize-y rounded-xl border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                      />
                      <p className="mt-1 text-xs text-stone-400">
                        Minimum 5 characters. Maximum 500 characters.
                      </p>
                    </div>
                  </fieldset>

                  <div className="flex flex-col-reverse gap-2 border-t border-stone-100 pt-4 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={actionLoading}
                      className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
                    >
                      {actionLoading && (
                        <RefreshCw size={16} className="animate-spin" />
                      )}
                      {adjustmentType === "ADJUSTMENT_IN"
                        ? "Increase Stock"
                        : "Decrease Stock"}
                    </button>
                  </div>
                </form>
              )}

              {/* Minimum stock form */}
              {modalMode === "minimum" && (
                <form onSubmit={handleUpdateMinimumStock} className="space-y-4">
                  <fieldset disabled={actionLoading} className="space-y-4">
                    <div>
                      <label
                        htmlFor="minimumStock"
                        className="mb-2 block text-sm font-semibold text-stone-700"
                      >
                        Minimum Stock Threshold (
                        {formatUnit(selectedItem.product.unit)})
                      </label>
                      <input
                        id="minimumStock"
                        type="number"
                        min="0"
                        step="0.001"
                        required
                        value={minimumStock}
                        onChange={(event) =>
                          setMinimumStock(event.target.value)
                        }
                        className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                      />
                      <p className="mt-2 text-xs text-stone-500">
                        BuildMart will flag this product when its available
                        quantity is at or below this threshold.
                      </p>
                    </div>
                  </fieldset>

                  <div className="flex flex-col-reverse gap-2 border-t border-stone-100 pt-4 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={actionLoading}
                      className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
                    >
                      {actionLoading && (
                        <RefreshCw size={16} className="animate-spin" />
                      )}
                      Save Minimum Stock
                    </button>
                  </div>
                </form>
              )}

              {/* Movement history */}
              {modalMode === "history" && (
                <div className="space-y-4">
                  {detailLoading && (
                    <div className="h-10 animate-pulse rounded-xl bg-stone-100" />
                  )}

                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-stone-900">
                      Stock Movements
                    </h4>
                    <span className="text-xs text-stone-500">
                      {movementPagination.total} records
                    </span>
                  </div>

                  {movementsLoading && (
                    <div
                      className="space-y-3"
                      role="status"
                      aria-label="Loading stock movements"
                    >
                      {[1, 2, 3].map((item) => (
                        <div
                          key={item}
                          className="h-16 animate-pulse rounded-xl bg-stone-100"
                        />
                      ))}
                    </div>
                  )}

                  {!movementsLoading && movements.length === 0 && (
                    <div className="rounded-xl bg-stone-50 px-4 py-10 text-center">
                      <Clock size={27} className="mx-auto text-stone-400" />
                      <p className="mt-3 text-sm font-semibold text-stone-700">
                        No stock movements found
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        Stock transactions will appear here.
                      </p>
                    </div>
                  )}

                  {!movementsLoading && movements.length > 0 && (
                    <div className="space-y-3">
                      {movements.map((movement) => {
                        const isIncrease =
                          movement.type === "PURCHASE" ||
                          movement.type === "RETURN" ||
                          movement.type === "ADJUSTMENT_IN";

                        return (
                          <div
                            key={movement.id}
                            className="rounded-xl border border-stone-200 p-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-start gap-3">
                                <div
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                    isIncrease
                                      ? "bg-green-50 text-green-600"
                                      : "bg-red-50 text-red-600"
                                  }`}
                                >
                                  {isIncrease ? (
                                    <Plus size={18} />
                                  ) : (
                                    <Minus size={18} />
                                  )}
                                </div>

                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-stone-900">
                                    {getMovementLabel(movement.type)}
                                  </p>
                                  <p className="mt-1 text-xs text-stone-500">
                                    {formatDate(movement.createdAt)}
                                  </p>
                                </div>
                              </div>

                              <p
                                className={`shrink-0 text-sm font-bold ${
                                  isIncrease ? "text-green-700" : "text-red-700"
                                }`}
                              >
                                {isIncrease ? "+" : "-"}
                                {formatQuantity(movement.quantity)}
                              </p>
                            </div>

                            {movement.notes && (
                              <p className="mt-3 text-sm text-stone-600">
                                {movement.notes}
                              </p>
                            )}

                            {movement.reference && (
                              <p className="mt-2 break-all text-xs text-stone-400">
                                Reference: {movement.reference}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!movementsLoading && movementPagination.totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-stone-100 pt-4">
                      <p className="text-xs text-stone-500">
                        Page {movementPagination.page} of{" "}
                        {movementPagination.totalPages}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleMovementPageChange(
                              movementPagination.page - 1,
                            )
                          }
                          disabled={
                            movementPagination.page <= 1 || movementsLoading
                          }
                          className="rounded-lg border border-stone-300 p-2 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                          aria-label="Previous movement page"
                        >
                          <ChevronLeft size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleMovementPageChange(
                              movementPagination.page + 1,
                            )
                          }
                          disabled={
                            movementPagination.page >=
                              movementPagination.totalPages || movementsLoading
                          }
                          className="rounded-lg border border-stone-300 p-2 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                          aria-label="Next movement page"
                        >
                          <ChevronRight size={17} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
