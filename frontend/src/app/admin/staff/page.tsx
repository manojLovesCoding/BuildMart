"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Search,
  Plus,
  RefreshCw,
  Users,
  UserCog,
  ShieldCheck,
  ShieldOff,
  Pencil,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

type StaffRole = "MANAGER" | "EMPLOYEE";

type Staff = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: StaffRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type StaffForm = {
  name: string;
  email: string;
  password: string;
  phone: string;
  role: StaffRole;
};

type Pagination = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type StaffListResponse = {
  success: boolean;
  staff: Staff[];
  pagination: Pagination;
};

type StaffResponse = {
  success: boolean;
  message?: string;
  staff: Staff;
};

type Message = {
  type: "success" | "error";
  text: string;
};

const initialForm: StaffForm = {
  name: "",
  email: "",
  password: "",
  phone: "",
  role: "EMPLOYEE",
};

const initialPagination: Pagination = {
  total: 0,
  page: 1,
  limit: 10,
  totalPages: 0,
};

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

export default function AdminStaffPage() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [pagination, setPagination] = useState<Pagination>(initialPagination);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sort, setSort] = useState("NEWEST");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [form, setForm] = useState<StaffForm>(initialForm);
  const [message, setMessage] = useState<Message | null>(null);

  const listControllerRef = useRef<AbortController | null>(null);
  const detailsControllerRef = useRef<AbortController | null>(null);
  const saveInProgressRef = useRef(false);
  const statusInProgressRef = useRef(false);
  const detailsRequestIdRef = useRef(0);

  const loadStaff = useCallback(
    async (showRefresh = false) => {
      listControllerRef.current?.abort();

      const controller = new AbortController();
      listControllerRef.current = controller;

      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "10",
          sort,
          role: roleFilter,
          status: statusFilter,
        });

        const trimmedSearch = search.trim();

        if (trimmedSearch) {
          params.set("search", trimmedSearch);
        }

        const response = await apiRequest<StaffListResponse>(
          `/admin/staff?${params.toString()}`,
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        setStaff(response.staff);
        setPagination(response.pagination);
      } catch (error) {
        if (controller.signal.aborted) return;

        setMessage({
          type: "error",
          text:
            error instanceof Error
              ? error.message
              : "Unable to load staff members.",
        });
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);

          if (listControllerRef.current === controller) {
            listControllerRef.current = null;
          }
        }
      }
    },
    [page, roleFilter, search, sort, statusFilter],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStaff();
    }, 300);

    return () => {
      window.clearTimeout(timer);
      listControllerRef.current?.abort();
    };
  }, [loadStaff]);

  useEffect(() => {
    return () => {
      listControllerRef.current?.abort();
      detailsControllerRef.current?.abort();
      detailsRequestIdRef.current += 1;
    };
  }, []);

  const openCreateModal = () => {
    setEditingStaff(null);
    setForm(initialForm);
    setMessage(null);
    setModalOpen(true);
  };

  const openEditModal = (member: Staff) => {
    setEditingStaff(member);
    setForm({
      name: member.name,
      email: member.email,
      password: "",
      phone: member.phone || "",
      role: member.role,
    });
    setMessage(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saveInProgressRef.current) return;

    setModalOpen(false);
    setEditingStaff(null);
    setForm(initialForm);
  };

  const handleFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (saveInProgressRef.current) return;

    setMessage(null);

    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim();

    if (trimmedName.length < 2) {
      setMessage({
        type: "error",
        text: "Name must contain at least 2 characters.",
      });
      return;
    }

    if (!trimmedEmail) {
      setMessage({
        type: "error",
        text: "Email address is required.",
      });
      return;
    }

    if (!editingStaff && form.password.length < 8) {
      setMessage({
        type: "error",
        text: "Password must contain at least 8 characters.",
      });
      return;
    }

    if (form.password && form.password.length < 8) {
      setMessage({
        type: "error",
        text: "Password must contain at least 8 characters.",
      });
      return;
    }

    if (form.password.length > 72) {
      setMessage({
        type: "error",
        text: "Password cannot exceed 72 characters.",
      });
      return;
    }

    const payload: Record<string, string> = {
      name: trimmedName,
      email: trimmedEmail,
      role: form.role,
      phone: form.phone.trim(),
    };

    if (form.password) {
      payload.password = form.password;
    }

    saveInProgressRef.current = true;
    setSaving(true);

    try {
      if (editingStaff) {
        const response = await apiRequest<StaffResponse>(
          `/admin/staff/${editingStaff.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          },
        );

        setMessage({
          type: "success",
          text: response.message || "Staff member updated successfully.",
        });
      } else {
        const response = await apiRequest<StaffResponse>("/admin/staff", {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            password: form.password,
          }),
        });

        setMessage({
          type: "success",
          text: response.message || "Staff member created successfully.",
        });
      }

      setModalOpen(false);
      setEditingStaff(null);
      setForm(initialForm);

      await loadStaff(true);
    } catch (error) {
      setMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Unable to save staff member.",
      });
    } finally {
      saveInProgressRef.current = false;
      setSaving(false);
    }
  };

  const closeDetails = () => {
    detailsControllerRef.current?.abort();
    detailsControllerRef.current = null;
    detailsRequestIdRef.current += 1;

    setDetailsOpen(false);
    setSelectedStaff(null);
    setDetailsLoading(false);
  };

  const openDetails = async (member: Staff) => {
    detailsControllerRef.current?.abort();

    const controller = new AbortController();
    detailsControllerRef.current = controller;

    const requestId = ++detailsRequestIdRef.current;

    setSelectedStaff(member);
    setDetailsOpen(true);
    setDetailsLoading(true);
    setMessage(null);

    try {
      const response = await apiRequest<StaffResponse>(
        `/admin/staff/${member.id}`,
        { signal: controller.signal },
      );

      if (
        controller.signal.aborted ||
        requestId !== detailsRequestIdRef.current
      ) {
        return;
      }

      setSelectedStaff(response.staff);
    } catch (error) {
      if (
        controller.signal.aborted ||
        requestId !== detailsRequestIdRef.current
      ) {
        return;
      }

      setMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Unable to load staff details.",
      });

      setDetailsOpen(false);
      setSelectedStaff(null);
    } finally {
      if (
        !controller.signal.aborted &&
        requestId === detailsRequestIdRef.current
      ) {
        setDetailsLoading(false);

        if (detailsControllerRef.current === controller) {
          detailsControllerRef.current = null;
        }
      }
    }
  };

  const toggleStatus = async (member: Staff) => {
    if (statusInProgressRef.current) return;

    const action = member.isActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${member.name}?`,
    );

    if (!confirmed) return;

    statusInProgressRef.current = true;
    setStatusUpdating(member.id);
    setMessage(null);

    try {
      const response = await apiRequest<StaffResponse>(
        `/admin/staff/${member.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isActive: !member.isActive,
          }),
        },
      );

      setMessage({
        type: "success",
        text: response.message || `Staff member ${action}d successfully.`,
      });

      if (selectedStaff?.id === member.id && response.staff) {
        setSelectedStaff(response.staff);
      }

      await loadStaff(true);
    } catch (error) {
      setMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : `Unable to ${action} staff member.`,
      });
    } finally {
      statusInProgressRef.current = false;
      setStatusUpdating(null);
    }
  };

  const updateFilter = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(1);
  };

  const activeCount = staff.filter((member) => member.isActive).length;
  const inactiveCount = staff.filter((member) => !member.isActive).length;
  const managerCount = staff.filter(
    (member) => member.role === "MANAGER",
  ).length;

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">
            Staff Management
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Manage managers and employees in your organization.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadStaff(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            <Plus size={18} />
            Add Staff
          </button>
        </div>
      </div>

      {/* Feedback */}
      {message && (
        <div
          role="alert"
          className={`flex items-start gap-3 rounded-xl border p-4 ${
            message.type === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
          ) : (
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
          )}

          <p className="flex-1 text-sm">{message.text}</p>

          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Dismiss message"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">Total Staff</p>
            <div className="rounded-xl bg-orange-100 p-2.5 text-orange-700">
              <Users size={20} />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-stone-900">
            {pagination.total}
          </p>
          <p className="mt-1 text-xs text-stone-500">Managers and employees</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">Active on Page</p>
            <div className="rounded-xl bg-green-100 p-2.5 text-green-700">
              <ShieldCheck size={20} />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-stone-900">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Active staff in current results
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">
              Managers on Page
            </p>
            <div className="rounded-xl bg-blue-100 p-2.5 text-blue-700">
              <UserCog size={20} />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-stone-900">
            {managerCount}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Managers in current results
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">
              Inactive on Page
            </p>
            <div className="rounded-xl bg-red-100 p-2.5 text-red-700">
              <ShieldOff size={20} />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-stone-900">
            {inactiveCount}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Inactive staff in current results
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search name, email or phone..."
              aria-label="Search staff"
              className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-10 pr-4 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(event) =>
              updateFilter(setRoleFilter, event.target.value)
            }
            aria-label="Filter by staff role"
            className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="ALL">All Roles</option>
            <option value="MANAGER">Managers</option>
            <option value="EMPLOYEE">Employees</option>
          </select>

          <select
            value={statusFilter}
            onChange={(event) =>
              updateFilter(setStatusFilter, event.target.value)
            }
            aria-label="Filter by staff status"
            className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <select
            value={sort}
            onChange={(event) => updateFilter(setSort, event.target.value)}
            aria-label="Sort staff"
            className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-700 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
          >
            <option value="NEWEST">Newest First</option>
            <option value="OLDEST">Oldest First</option>
            <option value="NAME_ASC">Name A–Z</option>
            <option value="NAME_DESC">Name Z–A</option>
            <option value="ROLE_ASC">Role</option>
          </select>
        </div>
      </div>

      {/* Staff table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div>
            <h3 className="font-bold text-stone-900">Staff Members</h3>
            <p className="mt-0.5 text-xs text-stone-500">
              {pagination.total} staff member(s) found
            </p>
          </div>

          <span className="rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-600">
            Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
          </span>
        </div>

        {loading ? (
          <div className="flex min-h-64 items-center justify-center">
            <LoaderCircle size={30} className="animate-spin text-orange-600" />
          </div>
        ) : staff.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
            <div className="rounded-2xl bg-stone-100 p-4 text-stone-400">
              <Users size={30} />
            </div>
            <h3 className="mt-4 font-semibold text-stone-800">
              No staff members found
            </h3>
            <p className="mt-1 text-sm text-stone-500">
              Try changing your search or filters, or add a new staff member.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
            >
              Add Staff
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left">
                <thead className="bg-stone-50">
                  <tr className="text-xs uppercase tracking-wider text-stone-500">
                    <th className="px-5 py-4 font-semibold">Staff Member</th>
                    <th className="px-5 py-4 font-semibold">Phone</th>
                    <th className="px-5 py-4 font-semibold">Role</th>
                    <th className="px-5 py-4 font-semibold">Joined</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-stone-100">
                  {staff.map((member) => (
                    <tr
                      key={member.id}
                      className="transition hover:bg-stone-50/70"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-700">
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-stone-900">
                              {member.name}
                            </p>
                            <p className="truncate text-xs text-stone-500">
                              {member.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-sm text-stone-600">
                        {member.phone || "—"}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            member.role === "MANAGER"
                              ? "bg-blue-50 text-blue-700"
                              : "bg-purple-50 text-purple-700"
                          }`}
                        >
                          {member.role}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm text-stone-600">
                        {formatDate(member.createdAt)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            member.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              member.isActive ? "bg-green-600" : "bg-red-600"
                            }`}
                          />
                          {member.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void openDetails(member)}
                            title="View details"
                            aria-label={`View ${member.name}`}
                            className="rounded-lg p-2 text-stone-500 transition hover:bg-blue-50 hover:text-blue-700"
                          >
                            <Eye size={17} />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            title="Edit staff"
                            aria-label={`Edit ${member.name}`}
                            className="rounded-lg p-2 text-stone-500 transition hover:bg-orange-50 hover:text-orange-700"
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            type="button"
                            onClick={() => void toggleStatus(member)}
                            disabled={statusUpdating === member.id}
                            title={member.isActive ? "Deactivate" : "Activate"}
                            aria-label={`${
                              member.isActive ? "Deactivate" : "Activate"
                            } ${member.name}`}
                            className={`rounded-lg p-2 transition disabled:opacity-50 ${
                              member.isActive
                                ? "text-stone-500 hover:bg-red-50 hover:text-red-700"
                                : "text-stone-500 hover:bg-green-50 hover:text-green-700"
                            }`}
                          >
                            {statusUpdating === member.id ? (
                              <LoaderCircle
                                size={17}
                                className="animate-spin"
                              />
                            ) : member.isActive ? (
                              <ShieldOff size={17} />
                            ) : (
                              <ShieldCheck size={17} />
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
            <div className="flex flex-col items-center justify-between gap-3 border-t border-stone-200 px-5 py-4 sm:flex-row">
              <p className="text-sm text-stone-500">
                Showing{" "}
                <span className="font-semibold text-stone-700">
                  {pagination.total === 0
                    ? 0
                    : (pagination.page - 1) * pagination.limit + 1}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-stone-700">
                  {Math.min(
                    pagination.page * pagination.limit,
                    pagination.total,
                  )}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-stone-700">
                  {pagination.total}
                </span>{" "}
                results
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <span className="px-2 text-sm font-medium text-stone-600">
                  {pagination.page} / {Math.max(pagination.totalPages, 1)}
                </span>

                <button
                  type="button"
                  disabled={page >= pagination.totalPages || loading}
                  onClick={() =>
                    setPage((current) =>
                      Math.min(pagination.totalPages, current + 1),
                    )
                  }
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

      {/* Create / Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-modal-title"
            className="my-auto w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-6 py-5">
              <div>
                <h3
                  id="staff-modal-title"
                  className="text-lg font-bold text-stone-900"
                >
                  {editingStaff ? "Edit Staff Member" : "Add New Staff"}
                </h3>
                <p className="mt-1 text-sm text-stone-500">
                  {editingStaff
                    ? "Update staff account information."
                    : "Create a manager or employee account."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close modal"
                className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-5 p-6">
              <fieldset disabled={saving} className="space-y-5">
                <div>
                  <label
                    htmlFor="staff-name"
                    className="mb-1.5 block text-sm font-semibold text-stone-700"
                  >
                    Full Name *
                  </label>
                  <input
                    id="staff-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={form.name}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Enter full name"
                    className="w-full rounded-xl border border-stone-300 px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-email"
                    className="mb-1.5 block text-sm font-semibold text-stone-700"
                  >
                    Email Address *
                  </label>
                  <input
                    id="staff-email"
                    type="email"
                    required
                    maxLength={254}
                    value={form.email}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        email: event.target.value,
                      }))
                    }
                    placeholder="name@example.com"
                    className="w-full rounded-xl border border-stone-300 px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-phone"
                    className="mb-1.5 block text-sm font-semibold text-stone-700"
                  >
                    Phone Number
                  </label>
                  <input
                    id="staff-phone"
                    type="tel"
                    maxLength={30}
                    value={form.phone}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        phone: event.target.value,
                      }))
                    }
                    placeholder="Enter phone number"
                    className="w-full rounded-xl border border-stone-300 px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-role"
                    className="mb-1.5 block text-sm font-semibold text-stone-700"
                  >
                    Staff Role *
                  </label>
                  <select
                    id="staff-role"
                    value={form.role}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        role: event.target.value as StaffRole,
                      }))
                    }
                    className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  >
                    <option value="EMPLOYEE">Employee</option>
                    <option value="MANAGER">Manager</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="staff-password"
                    className="mb-1.5 block text-sm font-semibold text-stone-700"
                  >
                    Password {editingStaff ? "(Optional)" : "*"}
                  </label>
                  <input
                    id="staff-password"
                    type="password"
                    required={!editingStaff}
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        password: event.target.value,
                      }))
                    }
                    placeholder={
                      editingStaff
                        ? "Leave blank to keep current password"
                        : "Minimum 8 characters"
                    }
                    className="w-full rounded-xl border border-stone-300 px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />
                  {editingStaff && (
                    <p className="mt-1.5 text-xs text-stone-500">
                      Only enter a password if you want to change it.
                    </p>
                  )}
                </div>
              </fieldset>

              {message && message.type === "error" && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  <AlertCircle size={17} className="mt-0.5 shrink-0" />
                  {message.text}
                </div>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-stone-200 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && (
                    <LoaderCircle size={17} className="animate-spin" />
                  )}
                  {saving
                    ? "Saving..."
                    : editingStaff
                      ? "Save Changes"
                      : "Create Staff"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff details modal */}
      {detailsOpen && selectedStaff && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetails();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-details-title"
            className="my-auto w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-6 py-5">
              <div>
                <h3
                  id="staff-details-title"
                  className="text-lg font-bold text-stone-900"
                >
                  Staff Details
                </h3>
                <p className="mt-1 text-sm text-stone-500">
                  Account information and access status.
                </p>
              </div>

              <button
                type="button"
                onClick={closeDetails}
                aria-label="Close details"
                className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-6">
              {detailsLoading ? (
                <div className="flex min-h-40 items-center justify-center">
                  <LoaderCircle
                    size={28}
                    className="animate-spin text-orange-600"
                  />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-100 text-2xl font-bold text-orange-700">
                      {selectedStaff.name.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-lg font-bold text-stone-900">
                        {selectedStaff.name}
                      </h4>
                      <p className="break-all text-sm text-stone-500">
                        {selectedStaff.email}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <span className="rounded-lg bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                          {selectedStaff.role}
                        </span>
                        <span
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            selectedStaff.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {selectedStaff.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                    <div className="flex justify-between gap-4 px-4 py-3">
                      <span className="text-sm text-stone-500">Phone</span>
                      <span className="text-right text-sm font-medium text-stone-800">
                        {selectedStaff.phone || "Not provided"}
                      </span>
                    </div>

                    <div className="flex justify-between gap-4 px-4 py-3">
                      <span className="text-sm text-stone-500">Joined</span>
                      <span className="text-right text-sm font-medium text-stone-800">
                        {formatDate(selectedStaff.createdAt)}
                      </span>
                    </div>

                    <div className="flex justify-between gap-4 px-4 py-3">
                      <span className="text-sm text-stone-500">
                        Last Updated
                      </span>
                      <span className="text-right text-sm font-medium text-stone-800">
                        {formatDate(selectedStaff.updatedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const member = selectedStaff;
                        closeDetails();
                        openEditModal(member);
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
                    >
                      <Pencil size={16} />
                      Edit Staff
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
