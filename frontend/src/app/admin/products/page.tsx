"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  RefreshCw,
  Package,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Power,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type ProductPricingType = "FIXED" | "AREA";

type Product = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  brand: string | null;
  pricingType: ProductPricingType;
  unit: string;
  price: string | number;
  isActive: boolean;
  category: {
    id: string;
    name: string;
    slug: string;
  } | null;
  inventory: {
    quantity: number;
    minStock: number;
    updatedAt?: string;
  } | null;
  images: {
    id: string;
    imageUrl: string;
    altText: string | null;
    isPrimary: boolean;
  }[];
  createdAt: string;
  updatedAt: string;
};

type Category = {
  id: string;
  name: string;
  slug: string;
};

type Pagination = {
  currentPage: number;
  limit: number;
  totalProducts: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type ProductsResponse = {
  success: boolean;
  message: string;
  products: Product[];
  pagination: Pagination;
};

type CategoriesResponse = {
  success: boolean;
  message: string;
  categories: Category[];
};

const ITEMS_PER_PAGE = 10;
const SEARCH_DEBOUNCE_MS = 350;

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const formatPrice = (price: string | number) => {
  const amount = Number(price);

  return Number.isFinite(amount) ? currencyFormatter.format(amount) : "—";
};

const formatUnit = (unit: string) => unit.replaceAll("_", " ");

const INITIAL_PAGINATION: Pagination = {
  currentPage: 1,
  limit: ITEMS_PER_PAGE,
  totalProducts: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [pricingType, setPricingType] = useState("");
  const [status, setStatus] = useState("ALL");

  const [pagination, setPagination] = useState<Pagination>(INITIAL_PAGINATION);

  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [actionError, setActionError] = useState("");
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);

  const statusUpdateInProgressRef = useRef(false);

  // Debounce search input to avoid an API request for every keystroke.
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [search]);

  // Fetch products whenever an applied filter or page changes.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;

      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(pagination.currentPage),
          limit: String(ITEMS_PER_PAGE),
          status,
        });

        if (debouncedSearch) {
          params.set("search", debouncedSearch);
        }

        if (categoryId) {
          params.set("categoryId", categoryId);
        }

        if (pricingType) {
          params.set("pricingType", pricingType);
        }

        const response = await apiRequest<ProductsResponse>(
          `/admin/products?${params.toString()}`,
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        setProducts(response.products);
        setPagination(response.pagination);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load products.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    });

    return () => controller.abort();
  }, [
    debouncedSearch,
    categoryId,
    pricingType,
    status,
    pagination.currentPage,
    refreshKey,
  ]);

  // Load categories independently so category failures do not block products.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;

      try {
        const response = await apiRequest<CategoriesResponse>(
          "/admin/products/categories",
          { signal: controller.signal },
        );

        if (!controller.signal.aborted) {
          setCategories(response.categories);
          setCategoryError("");
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setCategoryError(
            err instanceof Error ? err.message : "Unable to load categories.",
          );
        }
      }
    });

    return () => controller.abort();
  }, []);

  const resetPage = useCallback(() => {
    setPagination((current) =>
      current.currentPage === 1 ? current : { ...current, currentPage: 1 },
    );
  }, []);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    resetPage();
  };

  const handleCategoryChange = (value: string) => {
    setCategoryId(value);
    resetPage();
  };

  const handlePricingTypeChange = (value: string) => {
    setPricingType(value);
    resetPage();
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    resetPage();
  };

  const handlePageChange = (page: number) => {
    if (
      loading ||
      statusUpdateInProgressRef.current ||
      page < 1 ||
      page > pagination.totalPages
    ) {
      return;
    }

    setPagination((current) => ({
      ...current,
      currentPage: page,
    }));
  };

  const handleRefresh = () => {
    if (loading || statusUpdateInProgressRef.current) return;

    setRefreshKey((current) => current + 1);
  };

  const handleToggleStatus = async (product: Product) => {
    if (statusUpdateInProgressRef.current || loading) return;

    const action = product.isActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${product.name}"?`,
    );

    if (!confirmed) return;

    statusUpdateInProgressRef.current = true;

    try {
      setActionError("");
      setStatusUpdatingId(product.id);

      await apiRequest(`/admin/products/${product.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          isActive: !product.isActive,
        }),
      });

      // Reload server-side filtered results and accurate pagination counts.
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : `Unable to ${action} product.`,
      );
    } finally {
      statusUpdateInProgressRef.current = false;
      setStatusUpdatingId(null);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setCategoryId("");
    setPricingType("");
    setStatus("ALL");

    setPagination((current) => ({
      ...current,
      currentPage: 1,
    }));
  };

  const hasFilters =
    search.trim() !== "" ||
    categoryId !== "" ||
    pricingType !== "" ||
    status !== "ALL";

  const activeProducts = products.filter((product) => product.isActive).length;
  const inactiveProducts = products.length - activeProducts;

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Products</h2>
          <p className="mt-1 text-sm text-stone-500">
            Manage your BuildMart product catalogue.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || statusUpdatingId !== null}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <Link
            href="/admin/products/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            <Plus size={18} />
            Add Product
          </Link>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Total Products</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {pagination.totalProducts}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Package size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Active Products</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {activeProducts}
          </p>
          <p className="mt-1 text-xs text-stone-400">On the current page</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Inactive Products</p>
          <p className="mt-2 text-2xl font-bold text-stone-600">
            {inactiveProducts}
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

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search name, SKU or brand..."
              aria-label="Search products by name, SKU or brand"
              className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <select
            value={categoryId}
            onChange={(event) => handleCategoryChange(event.target.value)}
            aria-label="Filter by category"
            disabled={loading || statusUpdatingId !== null}
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-60"
          >
            <option value="">All Categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            value={pricingType}
            onChange={(event) => handlePricingTypeChange(event.target.value)}
            aria-label="Filter by pricing type"
            disabled={loading || statusUpdatingId !== null}
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-60"
          >
            <option value="">All Pricing Types</option>
            <option value="FIXED">Fixed Price</option>
            <option value="AREA">Area Based</option>
          </select>

          <select
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            aria-label="Filter by product status"
            disabled={loading || statusUpdatingId !== null}
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-60"
          >
            <option value="ALL">All Products</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        {categoryError && (
          <p className="mt-3 text-sm text-amber-700" role="status">
            Category filter unavailable: {categoryError}
          </p>
        )}
      </div>

      {/* Action error */}
      {actionError && (
        <div
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          role="alert"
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

      {/* Product table */}
      <div
        className="overflow-hidden rounded-2xl border border-stone-200 bg-white"
        aria-busy={loading}
      >
        <div className="flex flex-col justify-between gap-2 border-b border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-stone-900">Product Catalogue</h3>
            <p className="mt-1 text-xs text-stone-500">
              {pagination.totalProducts} product
              {pagination.totalProducts === 1 ? "" : "s"} found
            </p>
          </div>

          <p className="text-xs text-stone-500">
            Page {pagination.currentPage} of{" "}
            {Math.max(pagination.totalPages, 1)}
          </p>
        </div>

        {error && (
          <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-semibold">Unable to load products</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || statusUpdatingId !== null}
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
            aria-live="polite"
            aria-label="Loading products"
          >
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-14 animate-pulse rounded-xl bg-stone-100"
              />
            ))}
          </div>
        )}

        {!error && !loading && products.length === 0 && (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
              <Package size={30} />
            </div>

            <h3 className="mt-4 font-semibold text-stone-900">
              No products found
            </h3>

            <p className="mt-2 text-sm text-stone-500">
              {hasFilters
                ? "Try changing your search or filters."
                : "Start building your catalogue by adding your first product."}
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
              <Link
                href="/admin/products/new"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
              >
                <Plus size={17} />
                Add Product
              </Link>
            )}
          </div>
        )}

        {!error && !loading && products.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left">
                <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    <th scope="col" className="px-5 py-4 font-semibold">
                      Product
                    </th>
                    <th scope="col" className="px-5 py-4 font-semibold">
                      Category
                    </th>
                    <th scope="col" className="px-5 py-4 font-semibold">
                      Pricing
                    </th>
                    <th scope="col" className="px-5 py-4 font-semibold">
                      Stock
                    </th>
                    <th scope="col" className="px-5 py-4 font-semibold">
                      Status
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-4 text-right font-semibold"
                    >
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stone-100">
                  {products.map((product) => {
                    const quantity = product.inventory?.quantity ?? 0;
                    const minStock = product.inventory?.minStock ?? 0;

                    const stockStatus =
                      quantity <= 0
                        ? "Out of stock"
                        : quantity <= minStock
                          ? "Low stock"
                          : "In stock";

                    const stockClass =
                      quantity <= 0
                        ? "bg-red-50 text-red-700"
                        : quantity <= minStock
                          ? "bg-amber-50 text-amber-700"
                          : "bg-green-50 text-green-700";

                    return (
                      <tr
                        key={product.id}
                        className="transition hover:bg-stone-50"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                              <Package size={21} />
                            </div>

                            <div className="min-w-0">
                              <p className="max-w-[260px] truncate text-sm font-semibold text-stone-900">
                                {product.name}
                              </p>
                              <p className="mt-1 text-xs text-stone-500">
                                SKU: {product.sku}
                              </p>
                              {product.brand && (
                                <p className="mt-0.5 text-xs text-stone-400">
                                  {product.brand}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-sm font-medium text-stone-700">
                            {product.category?.name || "Uncategorized"}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-sm font-semibold text-stone-900">
                            {formatPrice(product.price)}
                          </p>
                          <p className="mt-1 text-xs text-stone-500">
                            Per {formatUnit(product.unit)}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-sm font-semibold text-stone-800">
                            {quantity}{" "}
                            <span className="font-normal text-stone-500">
                              {formatUnit(product.unit)}
                            </span>
                          </p>
                          <span
                            className={`mt-1 inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${stockClass}`}
                          >
                            {stockStatus}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              product.isActive
                                ? "bg-green-50 text-green-700"
                                : "bg-stone-100 text-stone-600"
                            }`}
                          >
                            {product.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/admin/products/${product.id}/edit`}
                              title="Edit product"
                              aria-label={`Edit ${product.name}`}
                              className="rounded-lg border border-stone-200 p-2 text-stone-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Pencil size={16} />
                            </Link>

                            <button
                              type="button"
                              onClick={() => void handleToggleStatus(product)}
                              disabled={statusUpdatingId !== null || loading}
                              title={
                                product.isActive
                                  ? "Deactivate product"
                                  : "Activate product"
                              }
                              aria-label={
                                product.isActive
                                  ? `Deactivate ${product.name}`
                                  : `Activate ${product.name}`
                              }
                              aria-busy={statusUpdatingId === product.id}
                              className={`rounded-lg border p-2 transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                product.isActive
                                  ? "border-stone-200 text-stone-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                  : "border-green-200 text-green-700 hover:bg-green-50"
                              }`}
                            >
                              {statusUpdatingId === product.id ? (
                                <RefreshCw size={16} className="animate-spin" />
                              ) : (
                                <Power size={16} />
                              )}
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
                Showing{" "}
                {Math.min(
                  (pagination.currentPage - 1) * pagination.limit + 1,
                  pagination.totalProducts,
                )}{" "}
                to{" "}
                {Math.min(
                  pagination.currentPage * pagination.limit,
                  pagination.totalProducts,
                )}{" "}
                of {pagination.totalProducts} products
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.currentPage - 1)}
                  disabled={
                    !pagination.hasPreviousPage ||
                    loading ||
                    statusUpdatingId !== null
                  }
                  aria-label="Go to previous page"
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <span
                  className="px-2 text-sm font-semibold text-stone-700"
                  aria-current="page"
                  aria-label={`Page ${pagination.currentPage}`}
                >
                  {pagination.currentPage}
                </span>

                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.currentPage + 1)}
                  disabled={
                    !pagination.hasNextPage ||
                    loading ||
                    statusUpdatingId !== null
                  }
                  aria-label="Go to next page"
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
