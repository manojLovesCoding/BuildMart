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

type ProductStatusResponse = {
  success: boolean;
  message: string;
  product: {
    id: string;
    name: string;
    sku: string;
    isActive: boolean;
    updatedAt: string;
  };
};

const ITEMS_PER_PAGE = 10;

const INITIAL_PAGINATION: Pagination = {
  currentPage: 1,
  limit: ITEMS_PER_PAGE,
  totalProducts: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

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

export default function ManagerProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [search, setSearch] = useState("");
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

  const statusUpdateInProgress = useRef(false);

  const fetchProducts = useCallback(
    async (signal?: AbortSignal): Promise<ProductsResponse> => {
      const params = new URLSearchParams({
        page: String(pagination.currentPage),
        limit: String(ITEMS_PER_PAGE),
        status,
      });

      const trimmedSearch = search.trim();

      if (trimmedSearch) {
        params.set("search", trimmedSearch);
      }

      if (categoryId) {
        params.set("categoryId", categoryId);
      }

      if (pricingType) {
        params.set("pricingType", pricingType);
      }

      return apiRequest<ProductsResponse>(
        `/manager/products?${params.toString()}`,
        { signal },
      );
    },
    [search, categoryId, pricingType, status, pagination.currentPage],
  );

  // Fetch products and cancel outdated requests.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;

      setLoading(true);
      setError("");

      try {
        const response = await fetchProducts(controller.signal);

        if (controller.signal.aborted) return;

        setProducts(response.products);
        setPagination(response.pagination);
        setError("");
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

    return () => {
      controller.abort();
    };
  }, [fetchProducts, refreshKey]);

  // Fetch categories independently.
  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;

      try {
        const response = await apiRequest<CategoriesResponse>(
          "/manager/products/categories",
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        setCategories(response.categories);
        setCategoryError("");
      } catch (err) {
        if (controller.signal.aborted) return;

        setCategoryError(
          err instanceof Error ? err.message : "Unable to load categories.",
        );
      }
    });

    return () => {
      controller.abort();
    };
  }, []);

  const resetPage = () => {
    setPagination((current) => ({
      ...current,
      currentPage: 1,
    }));
  };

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
    setPagination((current) => ({
      ...current,
      currentPage: page,
    }));
  };

  const handleRefresh = () => {
    setRefreshKey((current) => current + 1);
  };

  const handleToggleStatus = async (product: Product) => {
    if (statusUpdateInProgress.current) return;

    const action = product.isActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} "${product.name}"?`,
    );

    if (!confirmed) return;

    statusUpdateInProgress.current = true;
    setStatusUpdatingId(product.id);
    setActionError("");

    try {
      const response = await apiRequest<ProductStatusResponse>(
        `/manager/products/${product.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isActive: !product.isActive,
          }),
        },
      );

      setProducts((current) =>
        current.map((item) =>
          item.id === product.id
            ? {
                ...item,
                isActive: response.product.isActive,
                updatedAt: response.product.updatedAt,
              }
            : item,
        ),
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : `Unable to ${action} product.`,
      );
    } finally {
      statusUpdateInProgress.current = false;
      setStatusUpdatingId(null);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setCategoryId("");
    setPricingType("");
    setStatus("ALL");
    resetPage();
  };

  const hasFilters =
    search.trim() !== "" ||
    categoryId !== "" ||
    pricingType !== "" ||
    status !== "ALL";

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
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <Link
            href="/manager/products/new"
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
            {products.filter((product) => product.isActive).length}
          </p>
          <p className="mt-1 text-xs text-stone-400">On the current page</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Inactive Products</p>
          <p className="mt-2 text-2xl font-bold text-stone-600">
            {products.filter((product) => !product.isActive).length}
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
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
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
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="">All Pricing Types</option>
            <option value="FIXED">Fixed Price</option>
            <option value="AREA">Area Based</option>
          </select>

          <select
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            aria-label="Filter by product status"
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="ALL">All Products</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        {categoryError && (
          <p className="mt-3 text-sm text-amber-700">
            Category filter unavailable: {categoryError}
          </p>
        )}
      </div>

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

      {/* Product table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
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
                href="/manager/products/new"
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
                    <th className="px-5 py-4 font-semibold">Product</th>
                    <th className="px-5 py-4 font-semibold">Category</th>
                    <th className="px-5 py-4 font-semibold">Pricing</th>
                    <th className="px-5 py-4 font-semibold">Stock</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 text-right font-semibold">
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
                              href={`/manager/products/${product.id}/edit`}
                              title="Edit product"
                              aria-label={`Edit ${product.name}`}
                              className="rounded-lg border border-stone-200 p-2 text-stone-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Pencil size={16} />
                            </Link>

                            <button
                              type="button"
                              onClick={() => void handleToggleStatus(product)}
                              disabled={statusUpdatingId !== null}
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
                Showing {(pagination.currentPage - 1) * pagination.limit + 1} to{" "}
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
