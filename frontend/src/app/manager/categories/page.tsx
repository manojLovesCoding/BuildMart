"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import {
  Plus,
  Search,
  RefreshCw,
  Tags,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Power,
  X,
  Image as ImageIcon,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  isActive: boolean;
  _count: {
    products: number;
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

type CategoriesResponse = {
  success: boolean;
  categories: Category[];
  pagination: Pagination;
};

type CategoryMutationResponse = {
  success: boolean;
  message: string;
  category: Category;
};

type CategoryForm = {
  name: string;
  slug: string;
  description: string;
  image: string;
};

const ITEMS_PER_PAGE = 10;

const EMPTY_FORM: CategoryForm = {
  name: "",
  slug: "",
  description: "",
  image: "",
};

export default function ManagerCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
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
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const [form, setForm] = useState<CategoryForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false);
  const statusUpdatingRef = useRef(false);

  const fetchCategories = useCallback(
    async (signal: AbortSignal) => {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(ITEMS_PER_PAGE),
        status,
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      setLoading(true);
      setError("");

      try {
        const response = await apiRequest<CategoriesResponse>(
          `/manager/categories?${params.toString()}`,
          { signal },
        );

        if (signal.aborted) return;

        setCategories(response.categories);
        setPagination(response.pagination);
      } catch (err) {
        if (signal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load categories.",
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [search, status, currentPage],
  );

  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void fetchCategories(controller.signal);
      }
    });

    return () => {
      controller.abort();
    };
  }, [fetchCategories, refreshKey]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setCurrentPage(1);
  };

  const handleStatusChange = (value: string) => {
    setStatus(value);
    setCurrentPage(1);
  };

  const handleRefresh = () => {
    setRefreshKey((current) => current + 1);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const openCreateModal = () => {
    setEditingCategory(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setModalOpen(true);
  };

  const openEditModal = (category: Category) => {
    setEditingCategory(category);

    setForm({
      name: category.name,
      slug: category.slug,
      description: category.description || "",
      image: category.image || "",
    });

    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (savingRef.current) return;

    setModalOpen(false);
    setEditingCategory(null);
    setForm(EMPTY_FORM);
    setFormError("");
  };

  const handleFormChange = (field: keyof CategoryForm, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const handleSaveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (savingRef.current) return;

    setFormError("");
    setActionError("");
    setSuccessMessage("");

    const name = form.name.trim();

    if (!name) {
      setFormError("Category name is required.");
      return;
    }

    if (name.length > 100) {
      setFormError("Category name cannot exceed 100 characters.");
      return;
    }

    if (form.description.trim().length > 1000) {
      setFormError("Description cannot exceed 1000 characters.");
      return;
    }

    const image = form.image.trim();

    if (image) {
      try {
        const imageUrl = new URL(image);

        if (!["http:", "https:"].includes(imageUrl.protocol)) {
          throw new Error();
        }
      } catch {
        setFormError("Please enter a valid HTTP or HTTPS image URL.");
        return;
      }
    }

    const payload = {
      name,
      slug: form.slug.trim() || undefined,
      description: form.description.trim() || null,
      image: image || null,
    };

    savingRef.current = true;
    setSaving(true);

    try {
      let response: CategoryMutationResponse;

      if (editingCategory) {
        response = await apiRequest<CategoryMutationResponse>(
          `/manager/categories/${encodeURIComponent(editingCategory.id)}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          },
        );
      } else {
        response = await apiRequest<CategoryMutationResponse>(
          "/manager/categories",
          {
            method: "POST",
            body: JSON.stringify(payload),
          },
        );
      }

      setSuccessMessage(
        response.message ||
          (editingCategory
            ? "Category updated successfully."
            : "Category created successfully."),
      );

      setModalOpen(false);
      setEditingCategory(null);
      setForm(EMPTY_FORM);
      setCurrentPage(1);
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to save category.",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleToggleStatus = async (category: Category) => {
    if (statusUpdatingRef.current) return;

    const action = category.isActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      category.isActive
        ? `Are you sure you want to deactivate "${category.name}"? Categories with active products cannot be deactivated.`
        : `Are you sure you want to activate "${category.name}"?`,
    );

    if (!confirmed) return;

    statusUpdatingRef.current = true;
    setStatusUpdatingId(category.id);

    try {
      setActionError("");
      setSuccessMessage("");

      const response = await apiRequest<CategoryMutationResponse>(
        `/manager/categories/${encodeURIComponent(category.id)}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isActive: !category.isActive,
          }),
        },
      );

      setSuccessMessage(
        response.message || `Category ${action}d successfully.`,
      );

      setCategories((current) =>
        current.map((item) =>
          item.id === category.id
            ? {
                ...item,
                isActive: response.category.isActive,
              }
            : item,
        ),
      );

      setRefreshKey((current) => current + 1);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : `Unable to ${action} category.`,
      );
    } finally {
      statusUpdatingRef.current = false;
      setStatusUpdatingId(null);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setStatus("ALL");
    setCurrentPage(1);
  };

  const hasFilters = search.trim() !== "" || status !== "ALL";

  const activeCount = categories.filter((category) => category.isActive).length;

  const inactiveCount = categories.filter(
    (category) => !category.isActive,
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Categories</h2>
          <p className="mt-1 text-sm text-stone-500">
            Organize and manage your BuildMart product categories.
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
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            <Plus size={18} />
            Add Category
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-stone-500">Total Categories</p>
              <p className="mt-2 text-2xl font-bold text-stone-900">
                {pagination.total}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Tags size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Active Categories</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-stone-400">On the current page</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">Inactive Categories</p>
          <p className="mt-2 text-2xl font-bold text-stone-600">
            {inactiveCount}
          </p>
          <p className="mt-1 text-xs text-stone-400">On the current page</p>
        </div>
      </div>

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

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
            />

            <input
              type="search"
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Search category name or slug..."
              className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <select
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="ALL">All Categories</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>
      </div>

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

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold text-stone-900">Category Catalogue</h3>
            <p className="mt-1 text-xs text-stone-500">
              {pagination.total} categor
              {pagination.total === 1 ? "y" : "ies"} found
            </p>
          </div>

          <p className="text-xs text-stone-500">
            Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
          </p>
        </div>

        {error && (
          <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-semibold">Unable to load categories</p>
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
            aria-label="Loading categories"
          >
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-14 animate-pulse rounded-xl bg-stone-100"
              />
            ))}
          </div>
        )}

        {!error && !loading && categories.length === 0 && (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
              <Tags size={30} />
            </div>

            <h3 className="mt-4 font-semibold text-stone-900">
              No categories found
            </h3>

            <p className="mt-2 text-sm text-stone-500">
              {hasFilters
                ? "Try changing your search or filters."
                : "Start organizing your catalogue by adding your first category."}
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
                Add Category
              </button>
            )}
          </div>
        )}

        {!error && !loading && categories.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left">
                <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Category</th>
                    <th className="px-5 py-4 font-semibold">Slug</th>
                    <th className="px-5 py-4 font-semibold">Products</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stone-100">
                  {categories.map((category) => (
                    <tr
                      key={category.id}
                      className="transition hover:bg-stone-50"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-orange-50 text-orange-600">
                            {category.image ? (
                              <Image
                                src={category.image}
                                alt={category.name}
                                width={48}
                                height={48}
                                unoptimized
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <ImageIcon size={21} />
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="max-w-[250px] truncate text-sm font-semibold text-stone-900">
                              {category.name}
                            </p>

                            <p className="mt-1 max-w-[250px] truncate text-xs text-stone-500">
                              {category.description || "No description"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-md bg-stone-100 px-2 py-1 text-xs font-medium text-stone-600">
                          {category.slug}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-stone-800">
                          {category._count.products}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            category.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {category.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(category)}
                            title="Edit category"
                            aria-label={`Edit ${category.name}`}
                            className="rounded-lg border border-stone-200 p-2 text-stone-600 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(category)}
                            disabled={statusUpdatingId !== null}
                            title={
                              category.isActive
                                ? "Deactivate category"
                                : "Activate category"
                            }
                            aria-label={
                              category.isActive
                                ? `Deactivate ${category.name}`
                                : `Activate ${category.name}`
                            }
                            className={`rounded-lg border p-2 transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              category.isActive
                                ? "border-stone-200 text-stone-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                : "border-green-200 text-green-700 hover:bg-green-50"
                            }`}
                          >
                            {statusUpdatingId === category.id ? (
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

            <div className="flex flex-col justify-between gap-3 border-t border-stone-200 px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-sm text-stone-500">
                Showing {(pagination.page - 1) * pagination.limit + 1} to{" "}
                {Math.min(pagination.page * pagination.limit, pagination.total)}{" "}
                of {pagination.total} categories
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
            aria-labelledby="manager-category-modal-title"
            className="my-auto w-full max-w-xl rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-6 py-5">
              <div>
                <h3
                  id="manager-category-modal-title"
                  className="text-lg font-bold text-stone-900"
                >
                  {editingCategory ? "Edit Category" : "Create Category"}
                </h3>

                <p className="mt-1 text-sm text-stone-500">
                  {editingCategory
                    ? "Update your category information."
                    : "Add a new category to your catalogue."}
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

            <form onSubmit={handleSaveCategory}>
              <fieldset disabled={saving} className="contents">
                <div className="space-y-4 px-6 py-5">
                  <div>
                    <label
                      htmlFor="manager-category-name"
                      className="mb-1.5 block text-sm font-semibold text-stone-700"
                    >
                      Category Name *
                    </label>

                    <input
                      id="manager-category-name"
                      type="text"
                      required
                      maxLength={100}
                      value={form.name}
                      onChange={(event) =>
                        handleFormChange("name", event.target.value)
                      }
                      placeholder="e.g. Plywood"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="manager-category-slug"
                      className="mb-1.5 block text-sm font-semibold text-stone-700"
                    >
                      Slug
                    </label>

                    <input
                      id="manager-category-slug"
                      type="text"
                      value={form.slug}
                      onChange={(event) =>
                        handleFormChange("slug", event.target.value)
                      }
                      placeholder="Auto-generated if left empty"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
                    />

                    <p className="mt-1 text-xs text-stone-400">
                      A unique slug will be generated by the server if omitted.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="manager-category-description"
                      className="mb-1.5 block text-sm font-semibold text-stone-700"
                    >
                      Description
                    </label>

                    <textarea
                      id="manager-category-description"
                      rows={3}
                      maxLength={1000}
                      value={form.description}
                      onChange={(event) =>
                        handleFormChange("description", event.target.value)
                      }
                      placeholder="Describe this category..."
                      className="w-full resize-y rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="manager-category-image"
                      className="mb-1.5 block text-sm font-semibold text-stone-700"
                    >
                      Image URL
                    </label>

                    <input
                      id="manager-category-image"
                      type="url"
                      value={form.image}
                      onChange={(event) =>
                        handleFormChange("image", event.target.value)
                      }
                      placeholder="https://example.com/category.jpg"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-stone-100"
                    />

                    {form.image.trim() && (
                      <div className="mt-3 flex items-center gap-3 rounded-xl border border-stone-200 p-3">
                        <Image
                          src={form.image}
                          alt="Category preview"
                          width={64}
                          height={64}
                          unoptimized
                          className="h-16 w-16 rounded-lg object-cover"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />

                        <p className="break-all text-xs text-stone-500">
                          Image preview
                        </p>
                      </div>
                    )}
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
                    className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving && <RefreshCw size={16} className="animate-spin" />}

                    {saving
                      ? "Saving..."
                      : editingCategory
                        ? "Save Changes"
                        : "Create Category"}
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
