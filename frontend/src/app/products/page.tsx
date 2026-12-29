"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Package,
  ChevronLeft,
  ChevronRight,
  X,
  LoaderCircle,
  ImageIcon,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  _count: {
    products: number;
  };
};

type Product = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  brand: string | null;
  pricingType: "FIXED" | "AREA";
  unit: string;
  price: string | number;
  thickness: string | number | null;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  images: {
    id: string;
    imageUrl: string;
    altText: string | null;
    isPrimary: boolean;
  }[];
  inventory: {
    quantity: string | number;
  } | null;
};

type CategoryResponse = {
  success: boolean;
  categories: Category[];
};

type ProductResponse = {
  success: boolean;
  products: Product[];
  pagination: {
    currentPage: number;
    limit: number;
    totalProducts: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const formatPrice = (price: string | number) =>
  priceFormatter.format(Number(price));

function ProductsContent() {
  const searchParams = useSearchParams();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");

  const [category, setCategory] = useState(
    () => searchParams.get("category") || "",
  );

  const [pricingType, setPricingType] = useState("");

  // Keep draft price values separate from applied API filters.
  const [draftMinPrice, setDraftMinPrice] = useState("");
  const [draftMaxPrice, setDraftMaxPrice] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);

  const [pagination, setPagination] = useState({
    currentPage: 1,
    limit: 12,
    totalProducts: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  // Load categories once and cancel the request when unmounted.
  useEffect(() => {
    const controller = new AbortController();

    const loadCategories = async () => {
      try {
        const response = await apiRequest<CategoryResponse>("/categories", {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setCategories(response.categories || []);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error("Category loading error:", err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCategoryLoading(false);
        }
      }
    };

    void loadCategories();

    return () => {
      controller.abort();
    };
  }, []);

  // Fetch products when applied filters or pagination change.
  useEffect(() => {
    const controller = new AbortController();

    const fetchProducts = async () => {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();

      if (appliedSearch.trim()) {
        params.set("search", appliedSearch.trim());
      }

      if (category) params.set("category", category);
      if (pricingType) params.set("pricingType", pricingType);
      if (minPrice) params.set("minPrice", minPrice);
      if (maxPrice) params.set("maxPrice", maxPrice);

      params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", "12");

      try {
        const response = await apiRequest<ProductResponse>(
          `/products?${params.toString()}`,
          {
            signal: controller.signal,
          },
        );

        if (controller.signal.aborted) return;

        setProducts(response.products || []);
        setPagination(response.pagination);
      } catch (err) {
        if (controller.signal.aborted) return;

        setProducts([]);
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load products. Please try again.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void fetchProducts();

    return () => {
      controller.abort();
    };
  }, [
    appliedSearch,
    category,
    pricingType,
    minPrice,
    maxPrice,
    sort,
    page,
    retryCount,
  ]);

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(search);
  };

  const applyPriceFilter = () => {
    setMinPrice(draftMinPrice);
    setMaxPrice(draftMaxPrice);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch("");
    setAppliedSearch("");
    setCategory("");
    setPricingType("");

    setDraftMinPrice("");
    setDraftMaxPrice("");
    setMinPrice("");
    setMaxPrice("");

    setSort("newest");
    setPage(1);
  };

  const hasFilters =
    appliedSearch || category || pricingType || minPrice || maxPrice;

  return (
    <main className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white">
              <ShoppingBag size={21} />
            </div>
            <span className="text-2xl font-extrabold tracking-tight text-stone-900">
              Build<span className="text-orange-600">Mart</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-semibold text-stone-600 md:flex">
            <Link href="/" className="transition hover:text-orange-600">
              Home
            </Link>
            <Link href="/products" className="text-orange-600">
              Products
            </Link>
            <Link href="/orders" className="transition hover:text-orange-600">
              My Orders
            </Link>
            <Link
              href="/dashboard"
              className="transition hover:text-orange-600"
            >
              My Account
            </Link>
          </nav>

          <Link
            href="/login"
            className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-700"
          >
            Login
          </Link>
        </div>
      </header>

      {/* Page heading */}
      <section className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <p className="mb-2 text-sm font-bold uppercase tracking-wider text-orange-600">
            Explore our collection
          </p>
          <h1 className="text-3xl font-extrabold text-stone-900 sm:text-4xl">
            All Products
          </h1>
          <p className="mt-3 max-w-2xl text-stone-600">
            Find quality plywood, glass, laminates, hardware, tools and
            everything you need for your next project.
          </p>

          {/* Search */}
          <form onSubmit={handleSearch} className="mt-7 flex max-w-2xl gap-2">
            <div className="relative flex-1">
              <Search
                size={19}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products, brands or SKU..."
                className="w-full rounded-xl border border-stone-300 bg-stone-50 py-3.5 pl-11 pr-4 text-sm text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-700"
            >
              Search
            </button>
          </form>
        </div>
      </section>

      {/* Catalogue */}
      <section className="mx-auto max-w-7xl px-4 py-9 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[250px_1fr]">
          {/* Filters sidebar */}
          <aside className="h-fit rounded-2xl border border-stone-200 bg-white p-5">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-bold text-stone-900">
                <SlidersHorizontal size={18} />
                Filters
              </h2>

              {hasFilters && (
                <button
                  onClick={clearFilters}
                  className="text-xs font-bold text-orange-600 hover:text-orange-700"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Categories */}
            <div className="border-b border-stone-200 pb-6">
              <h3 className="mb-4 text-sm font-bold text-stone-900">
                Categories
              </h3>

              {categoryLoading ? (
                <p className="text-sm text-stone-400">Loading categories...</p>
              ) : (
                <div className="space-y-3">
                  <button
                    onClick={() => {
                      setCategory("");
                      setPage(1);
                    }}
                    className={`flex w-full items-center justify-between text-left text-sm ${
                      !category
                        ? "font-bold text-orange-600"
                        : "text-stone-600 hover:text-orange-600"
                    }`}
                  >
                    All Categories
                  </button>

                  {categories.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setCategory(item.slug);
                        setPage(1);
                      }}
                      className={`flex w-full items-center justify-between gap-2 text-left text-sm ${
                        category === item.slug
                          ? "font-bold text-orange-600"
                          : "text-stone-600 hover:text-orange-600"
                      }`}
                    >
                      <span>{item.name}</span>
                      <span className="text-xs text-stone-400">
                        {item._count.products}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Pricing type */}
            <div className="border-b border-stone-200 py-6">
              <h3 className="mb-4 text-sm font-bold text-stone-900">
                Pricing Type
              </h3>

              <div className="space-y-3">
                {[
                  { label: "All Products", value: "" },
                  { label: "Fixed Price", value: "FIXED" },
                  { label: "Area Based", value: "AREA" },
                ].map((item) => (
                  <label
                    key={item.value || "all"}
                    className="flex cursor-pointer items-center gap-2 text-sm text-stone-600"
                  >
                    <input
                      type="radio"
                      name="pricingType"
                      checked={pricingType === item.value}
                      onChange={() => {
                        setPricingType(item.value);
                        setPage(1);
                      }}
                      className="accent-orange-600"
                    />
                    {item.label}
                  </label>
                ))}
              </div>
            </div>

            {/* Price range */}
            <div className="pt-6">
              <h3 className="mb-4 text-sm font-bold text-stone-900">
                Price Range
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="0"
                  placeholder="Min ₹"
                  value={draftMinPrice}
                  onChange={(event) => setDraftMinPrice(event.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-orange-500"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Max ₹"
                  value={draftMaxPrice}
                  onChange={(event) => setDraftMaxPrice(event.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-orange-500"
                />
              </div>
              <button
                onClick={applyPriceFilter}
                className="mt-3 w-full rounded-lg border border-orange-600 py-2 text-sm font-bold text-orange-600 transition hover:bg-orange-50"
              >
                Apply Price
              </button>
            </div>
          </aside>

          {/* Products section */}
          <div>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-extrabold text-stone-900">
                  Browse Products
                </h2>
                <p className="mt-1 text-sm text-stone-500">
                  {loading
                    ? "Loading products..."
                    : `${pagination.totalProducts} products found`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="whitespace-nowrap text-sm text-stone-500">
                  Sort by:
                </span>
                <select
                  value={sort}
                  onChange={(event) => {
                    setSort(event.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-800 outline-none focus:border-orange-500"
                >
                  <option value="newest">Newest First</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="name_asc">Name: A to Z</option>
                  <option value="name_desc">Name: Z to A</option>
                </select>
              </div>
            </div>

            {/* Active filters */}
            {hasFilters && (
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {appliedSearch && (
                  <span className="flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700">
                    Search: {appliedSearch}
                    <button
                      onClick={() => {
                        setSearch("");
                        setAppliedSearch("");
                        setPage(1);
                      }}
                      aria-label="Remove search filter"
                    >
                      <X size={13} />
                    </button>
                  </span>
                )}
                {category && (
                  <span className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700">
                    {categories.find((item) => item.slug === category)?.name ||
                      category}
                  </span>
                )}
              </div>
            )}

            {/* Loading */}
            {loading && (
              <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-stone-200 bg-white">
                <LoaderCircle
                  size={34}
                  className="animate-spin text-orange-600"
                />
                <p className="mt-3 text-sm text-stone-500">
                  Loading products...
                </p>
              </div>
            )}

            {/* Error */}
            {!loading && error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
                <p className="font-semibold text-red-700">{error}</p>
                <button
                  onClick={() => setRetryCount((current) => current + 1)}
                  className="mt-4 rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
                >
                  Try Again
                </button>
              </div>
            )}

            {/* Empty state */}
            {!loading && !error && products.length === 0 && (
              <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-stone-200 bg-white px-5 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-orange-50 text-orange-600">
                  <Package size={30} />
                </div>
                <h3 className="mt-5 text-lg font-bold text-stone-900">
                  No products found
                </h3>
                <p className="mt-2 max-w-sm text-sm text-stone-500">
                  We could not find products matching your search or filters.
                  Try changing your search criteria.
                </p>
                <button
                  onClick={clearFilters}
                  className="mt-5 rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
                >
                  Clear Filters
                </button>
              </div>
            )}

            {/* Product cards */}
            {!loading && !error && products.length > 0 && (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {products.map((product) => {
                    const image = product.images?.[0];
                    const quantity = Number(product.inventory?.quantity ?? 0);
                    const inStock = quantity > 0;
                    const unit = product.unit.replace("_", " ").toLowerCase();

                    return (
                      <article
                        key={product.id}
                        className="group overflow-hidden rounded-2xl border border-stone-200 bg-white transition duration-300 hover:-translate-y-1 hover:border-orange-200 hover:shadow-lg"
                      >
                        <Link
                          href={`/products/${product.slug}`}
                          className="block"
                        >
                          <div className="relative flex h-52 items-center justify-center overflow-hidden bg-stone-100">
                            {image?.imageUrl ? (
                              <Image
                                src={image.imageUrl}
                                alt={image.altText || product.name}
                                fill
                                sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                                className="object-cover transition duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex flex-col items-center text-stone-300">
                                <ImageIcon size={44} />
                                <span className="mt-2 text-xs">
                                  No image available
                                </span>
                              </div>
                            )}

                            <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-stone-700 shadow-sm">
                              {product.category.name}
                            </span>

                            <span
                              className={`absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-bold ${
                                inStock
                                  ? "bg-green-100 text-green-700"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              {inStock ? "In Stock" : "Out of Stock"}
                            </span>
                          </div>

                          <div className="p-5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                              {product.brand || product.sku}
                            </p>

                            <h3 className="mt-2 line-clamp-2 min-h-12 text-base font-bold text-stone-900 transition group-hover:text-orange-600">
                              {product.name}
                            </h3>

                            <div className="mt-4 flex items-end justify-between gap-3">
                              <div>
                                <p className="text-xl font-extrabold text-orange-600">
                                  {formatPrice(product.price)}
                                </p>
                                <p className="mt-1 text-xs text-stone-500">
                                  Per {unit}
                                </p>
                              </div>

                              <span className="rounded-lg border border-stone-200 px-3 py-2 text-xs font-bold text-stone-600 transition group-hover:border-orange-600 group-hover:bg-orange-600 group-hover:text-white">
                                View Details
                              </span>
                            </div>
                          </div>
                        </Link>
                      </article>
                    );
                  })}
                </div>

                {/* Pagination */}
                {pagination.totalPages > 1 && (
                  <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
                    <button
                      disabled={!pagination.hasPreviousPage}
                      onClick={() => {
                        setPage((current) => Math.max(1, current - 1));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm font-semibold text-stone-700 transition hover:border-orange-500 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft size={17} />
                      Previous
                    </button>

                    <span className="px-3 text-sm font-semibold text-stone-600">
                      Page {pagination.currentPage} of {pagination.totalPages}
                    </span>

                    <button
                      disabled={!pagination.hasNextPage}
                      onClick={() => {
                        setPage((current) => current + 1);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm font-semibold text-stone-700 transition hover:border-orange-500 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                      <ChevronRight size={17} />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-10 bg-stone-900 py-8 text-center text-sm text-stone-400">
        <p>© {new Date().getFullYear()} BuildMart. All rights reserved.</p>
      </footer>
    </main>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-stone-50">
          <div className="flex flex-col items-center">
            <LoaderCircle size={34} className="animate-spin text-orange-600" />
            <p className="mt-3 text-sm text-stone-500">Loading products...</p>
          </div>
        </main>
      }
    >
      <ProductsContent />
    </Suspense>
  );
}
