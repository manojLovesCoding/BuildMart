"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Package,
  ChevronLeft,
  ChevronRight,
  X,
  Eye,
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

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const formatPrice = (price: string | number) => {
  const amount = Number(price);

  if (!Number.isFinite(amount)) {
    return "—";
  }

  return currencyFormatter.format(amount);
};

const formatUnit = (unit: string) => unit.replaceAll("_", " ");

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error ? error.message : fallback;
};

const getStockStatus = (quantity: number, minStock: number) => {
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

export default function EmployeeProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [pricingType, setPricingType] = useState("");

  const [pagination, setPagination] = useState<Pagination>({
    currentPage: 1,
    limit: ITEMS_PER_PAGE,
    totalProducts: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [error, setError] = useState("");
  const [categoryError, setCategoryError] = useState("");

  const fetchProducts = useCallback(async (): Promise<ProductsResponse> => {
    const params = new URLSearchParams({
      page: String(pagination.currentPage),
      limit: String(ITEMS_PER_PAGE),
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
      `/employee/products?${params.toString()}`,
    );
  }, [search, categoryId, pricingType, pagination.currentPage]);

  // Fetch products whenever the filters, page, or refresh key changes.
  useEffect(() => {
    let active = true;

    Promise.resolve()
      .then(() => fetchProducts())
      .then((response) => {
        if (!active) return;

        setProducts(response.products);
        setPagination(response.pagination);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;

        setError(getErrorMessage(err, "Unable to load products."));
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchProducts, refreshKey]);

  // Categories are loaded independently so a category failure
  // does not prevent the product catalogue from being displayed.
  useEffect(() => {
    let active = true;

    Promise.resolve()
      .then(() =>
        apiRequest<CategoriesResponse>("/employee/products/categories"),
      )
      .then((response) => {
        if (!active) return;

        setCategories(response.categories);
        setCategoryError("");
      })
      .catch((err: unknown) => {
        if (!active) return;

        setCategoryError(getErrorMessage(err, "Unable to load categories."));
      });

    return () => {
      active = false;
    };
  }, []);

  const resetPage = () => {
    setLoading(true);
    setError("");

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

  const handlePageChange = (page: number) => {
    if (loading || page < 1 || page > pagination.totalPages) {
      return;
    }

    setLoading(true);
    setError("");

    setPagination((current) => ({
      ...current,
      currentPage: page,
    }));
  };

  const handleRefresh = () => {
    if (loading || refreshing) return;

    setLoading(true);
    setRefreshing(true);
    setError("");

    setRefreshKey((current) => current + 1);
  };

  const clearFilters = () => {
    setSearch("");
    setCategoryId("");
    setPricingType("");
    resetPage();
  };

  const hasFilters =
    search.trim() !== "" || categoryId !== "" || pricingType !== "";

  const showingFrom =
    pagination.totalProducts === 0
      ? 0
      : (pagination.currentPage - 1) * pagination.limit + 1;

  const showingTo = Math.min(
    pagination.currentPage * pagination.limit,
    pagination.totalProducts,
  );

  return (
    <div className="space-y-6" aria-busy={loading}>
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Products</h2>
          <p className="mt-1 text-sm text-stone-500">
            Browse the active BuildMart product catalogue.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Total Active Products</p>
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
          <p className="text-sm text-stone-500">Products on This Page</p>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {products.length}
          </p>
          <p className="mt-1 text-xs text-stone-400">Current page results</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Available Categories</p>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {categories.length}
          </p>
          <p className="mt-1 text-xs text-stone-400">
            Categories available to browse
          </p>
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
              placeholder="Search name, SKU or brand..."
              aria-label="Search products by name, SKU or brand"
              className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <select
            value={categoryId}
            onChange={(event) => handleCategoryChange(event.target.value)}
            aria-label="Filter products by category"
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
            aria-label="Filter products by pricing type"
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="">All Pricing Types</option>
            <option value="FIXED">Fixed Price</option>
            <option value="AREA">Area Based</option>
          </select>
        </div>

        {categoryError && (
          <p className="mt-3 text-sm text-amber-700" role="status">
            Category filter unavailable: {categoryError}
          </p>
        )}
      </div>

      {/* Product table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-stone-900">Product Catalogue</h3>
            <p className="mt-1 text-xs text-stone-500">
              {pagination.totalProducts} active product
              {pagination.totalProducts === 1 ? "" : "s"} found
            </p>
          </div>

          <p className="text-xs text-stone-500">
            Page {pagination.currentPage} of{" "}
            {Math.max(pagination.totalPages, 1)}
          </p>
        </div>

        {error && (
          <div
            className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            role="alert"
          >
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
            aria-label="Loading products"
            role="status"
          >
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-14 animate-pulse rounded-xl bg-stone-100"
              />
            ))}
            <span className="sr-only">Loading products...</span>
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
                : "There are currently no active products available."}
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

        {!error && !loading && products.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left">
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
                      Details
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stone-100">
                  {products.map((product) => {
                    const quantity = product.inventory?.quantity ?? 0;
                    const minStock = product.inventory?.minStock ?? 0;
                    const stockStatus = getStockStatus(quantity, minStock);
                    const primaryImage = product.images.find(
                      (image) => image.isPrimary,
                    );

                    return (
                      <tr
                        key={product.id}
                        className="transition hover:bg-stone-50"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-orange-50 text-orange-600">
                              {primaryImage?.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={primaryImage.imageUrl}
                                  alt={primaryImage.altText || product.name}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <Package size={21} />
                              )}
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
                          <p className="mt-1 text-xs text-stone-400">
                            {product.pricingType === "AREA"
                              ? "Area based"
                              : "Fixed price"}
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
                            className={`mt-1 inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${stockStatus.className}`}
                          >
                            {stockStatus.label}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <span className="inline-flex rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
                            Active
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right">
                          <Link
                            href={`/employee/products/${product.id}`}
                            title="View product details"
                            aria-label={`View ${product.name}`}
                            className="inline-flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-stone-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
                          >
                            <Eye size={16} />
                            View
                          </Link>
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
                Showing {showingFrom} to {showingTo} of{" "}
                {pagination.totalProducts} products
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
