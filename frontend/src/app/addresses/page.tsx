
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  ShoppingBag,
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Star,
  ArrowLeft,
  X,
  Loader2,
  Home,
  Phone,
  UserRound,
  MapPinned,
  CheckCircle2,
} from "lucide-react";
import { toast } from "react-toastify";

import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";

interface Address {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AddressResponse {
  success: boolean;
  message?: string;
  addresses?: Address[];
  address?: Address;
}

interface AddressFormData {
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

const initialFormData: AddressFormData = {
  fullName: "",
  phone: "",
  addressLine: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  isDefault: false,
};

const inputClassName =
  "w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100";

const labelClassName = "mb-2 block text-sm font-semibold text-gray-800";

function AddressesContent() {
  const { user } = useAuth();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [settingDefault, setSettingDefault] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [formData, setFormData] = useState<AddressFormData>(initialFormData);
  const [deleteAddress, setDeleteAddress] = useState<Address | null>(null);

  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const settingDefaultRef = useRef(false);

  // Fetch addresses. An optional signal allows outdated requests to be cancelled.
  const fetchAddresses = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      try {
        setLoading(true);

        const response = await apiRequest<AddressResponse>("/addresses", {
          signal,
        });

        if (signal?.aborted) return;

        setAddresses(response.addresses || []);
      } catch (error) {
        if (signal?.aborted) return;

        toast.error(
          error instanceof Error ? error.message : "Unable to fetch addresses",
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();

    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void fetchAddresses(controller.signal);
      }
    });

    return () => {
      controller.abort();
    };
  }, [fetchAddresses]);

  const resetForm = useCallback(() => {
    setIsFormOpen(false);
    setEditingAddress(null);
    setFormData(initialFormData);
  }, []);

  // Open add address form.
  const handleAddAddress = () => {
    setEditingAddress(null);

    setFormData({
      ...initialFormData,
      fullName: user?.name || "",
      phone: user?.phone || "",
      isDefault: addresses.length === 0,
    });

    setIsFormOpen(true);
  };

  // Open edit address form.
  const handleEditAddress = (address: Address) => {
    setEditingAddress(address);

    setFormData({
      fullName: address.fullName,
      phone: address.phone,
      addressLine: address.addressLine,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
      isDefault: address.isDefault,
    });

    setIsFormOpen(true);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  // Add or update address.
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (savingRef.current) return;

    savingRef.current = true;
    setSaving(true);

    try {
      const endpoint = editingAddress
        ? `/addresses/${editingAddress.id}`
        : "/addresses";

      const method = editingAddress ? "PUT" : "POST";

      const response = await apiRequest<AddressResponse>(endpoint, {
        method,
        body: JSON.stringify(formData),
      });

      if (!response.success) {
        throw new Error(response.message || "Unable to save address.");
      }

      toast.success(
        response.message ||
          (editingAddress
            ? "Address updated successfully"
            : "Address added successfully"),
      );

      resetForm();

      if (response.address) {
        const updatedAddress = response.address;

        setAddresses((previous) => {
          if (editingAddress) {
            return previous.map((address) =>
              address.id === updatedAddress.id
                ? updatedAddress
                : updatedAddress.isDefault
                  ? { ...address, isDefault: false }
                  : address,
            );
          }

          return [
            ...previous.map((address) =>
              updatedAddress.isDefault
                ? { ...address, isDefault: false }
                : address,
            ),
            updatedAddress,
          ];
        });
      } else if (response.addresses) {
        setAddresses(response.addresses);
      } else {
        await fetchAddresses();
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to save address",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // Set default address.
  const handleSetDefault = async (addressId: string) => {
    if (settingDefaultRef.current) return;

    settingDefaultRef.current = true;
    setSettingDefault(addressId);

    try {
      const response = await apiRequest<AddressResponse>(
        `/addresses/${addressId}/default`,
        {
          method: "PATCH",
        },
      );

      if (!response.success) {
        throw new Error(response.message || "Unable to update default address.");
      }

      toast.success(
        response.message || "Default address updated successfully",
      );

      if (response.addresses) {
        setAddresses(response.addresses);
      } else {
        setAddresses((previous) =>
          previous.map((address) => ({
            ...address,
            isDefault: address.id === addressId,
          })),
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to update default address",
      );
    } finally {
      settingDefaultRef.current = false;
      setSettingDefault(null);
    }
  };

  // Delete address.
  const handleDeleteAddress = async () => {
    if (!deleteAddress || deletingRef.current) return;

    deletingRef.current = true;
    setDeleting(true);

    try {
      const response = await apiRequest<AddressResponse>(
        `/addresses/${deleteAddress.id}`,
        {
          method: "DELETE",
        },
      );

      if (!response.success) {
        throw new Error(response.message || "Unable to delete address.");
      }

      toast.success(response.message || "Address deleted successfully");

      setDeleteAddress(null);

      if (response.addresses) {
        setAddresses(response.addresses);
      } else {
        // Refresh because the backend may automatically select a new default.
        await fetchAddresses();
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to delete address",
      );
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-100">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2">
            <div className="rounded-xl bg-orange-600 p-2 text-white">
              <ShoppingBag size={23} />
            </div>

            <span className="text-2xl font-extrabold tracking-tight text-gray-900">
              Build<span className="text-orange-600">Mart</span>
            </span>
          </Link>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-600"
          >
            <ArrowLeft size={17} />
            Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-orange-600">
              My Account
            </p>

            <h1 className="mt-2 text-3xl font-bold text-gray-900">
              My Addresses
            </h1>

            <p className="mt-2 text-sm text-gray-600">
              Manage your delivery addresses for a convenient checkout.
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddAddress}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700"
          >
            <Plus size={19} />
            Add New Address
          </button>
        </div>

        {!loading && (
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-orange-100 bg-orange-50 p-4">
            <div className="rounded-xl bg-white p-3 text-orange-600">
              <MapPin size={22} />
            </div>

            <div>
              <p className="font-bold text-gray-900">
                {addresses.length} Saved{" "}
                {addresses.length === 1 ? "Address" : "Addresses"}
              </p>

              <p className="mt-1 text-xs text-gray-600">
                Your saved delivery locations.
              </p>
            </div>
          </div>
        )}

        {loading && (
          <div className="flex min-h-64 items-center justify-center rounded-2xl border border-gray-200 bg-white">
            <div className="text-center">
              <Loader2
                size={35}
                className="mx-auto animate-spin text-orange-600"
              />

              <p className="mt-4 text-sm font-medium text-gray-600">
                Loading your addresses...
              </p>
            </div>
          </div>
        )}

        {!loading && addresses.length === 0 && (
          <div className="rounded-3xl border border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
              <MapPin size={38} />
            </div>

            <h2 className="mt-6 text-xl font-bold text-gray-900">
              No addresses saved yet
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-600">
              Add your delivery address to make your future BuildMart purchases
              easier.
            </p>

            <button
              type="button"
              onClick={handleAddAddress}
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
            >
              <Plus size={18} />
              Add Your First Address
            </button>
          </div>
        )}

        {!loading && addresses.length > 0 && (
          <div className="grid gap-5 md:grid-cols-2">
            {addresses.map((address) => (
              <div
                key={address.id}
                className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-orange-50 p-3 text-orange-600">
                      <Home size={22} />
                    </div>

                    <div>
                      <h3 className="font-bold text-gray-900">
                        {address.fullName}
                      </h3>

                      <p className="mt-1 text-xs text-gray-600">
                        Delivery Address
                      </p>
                    </div>
                  </div>

                  {address.isDefault && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700">
                      <CheckCircle2 size={14} />
                      Default
                    </span>
                  )}
                </div>

                <div className="space-y-4 p-5">
                  <div className="flex items-start gap-3">
                    <MapPinned
                      size={18}
                      className="mt-0.5 shrink-0 text-orange-600"
                    />

                    <p className="text-sm leading-6 text-gray-700">
                      {address.addressLine}
                      <br />
                      {address.city}, {address.state}
                      <br />
                      {address.postalCode}, {address.country}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <Phone size={17} className="shrink-0 text-orange-600" />
                    <p className="text-sm text-gray-700">{address.phone}</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <UserRound size={17} className="shrink-0 text-orange-600" />
                    <p className="text-sm text-gray-700">{address.fullName}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-stone-50 p-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleEditAddress(address)}
                      className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-800 transition hover:border-orange-200 hover:text-orange-600"
                    >
                      <Pencil size={14} />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteAddress(address)}
                      className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:border-red-200 hover:bg-red-50"
                    >
                      <Trash2 size={14} />
                      Delete
                    </button>
                  </div>

                  {!address.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(address.id)}
                      disabled={settingDefault !== null}
                      className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-orange-600 transition hover:bg-orange-50 disabled:opacity-50"
                    >
                      {settingDefault === address.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Star size={14} />
                      )}
                      Set Default
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="address-form-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-6 py-5">
              <div>
                <h2
                  id="address-form-title"
                  className="text-xl font-bold text-gray-900"
                >
                  {editingAddress ? "Edit Address" : "Add New Address"}
                </h2>

                <p className="mt-1 text-xs text-gray-600">
                  Enter your delivery information below.
                </p>
              </div>

              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                aria-label="Close address form"
                className="rounded-xl p-2 text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
              >
                <X size={22} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="fullName" className={labelClassName}>
                    Full Name *
                  </label>

                  <input
                    id="fullName"
                    name="fullName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={formData.fullName}
                    onChange={handleInputChange}
                    placeholder="Enter full name"
                    className={inputClassName}
                    disabled={saving}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="phone" className={labelClassName}>
                    Phone Number *
                  </label>

                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    required
                    minLength={10}
                    maxLength={20}
                    value={formData.phone}
                    onChange={handleInputChange}
                    placeholder="Enter phone number"
                    className={inputClassName}
                    disabled={saving}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="addressLine" className={labelClassName}>
                    Address *
                  </label>

                  <input
                    id="addressLine"
                    name="addressLine"
                    type="text"
                    required
                    minLength={5}
                    maxLength={255}
                    value={formData.addressLine}
                    onChange={handleInputChange}
                    placeholder="House number, street, area, landmark"
                    className={inputClassName}
                    disabled={saving}
                  />
                </div>

                <div>
                  <label htmlFor="city" className={labelClassName}>
                    City *
                  </label>

                  <input
                    id="city"
                    name="city"
                    type="text"
                    required
                    minLength={2}
                    value={formData.city}
                    onChange={handleInputChange}
                    placeholder="Enter city"
                    className={inputClassName}
                    disabled={saving}
                  />
                </div>

                <div>
                  <label htmlFor="state" className={labelClassName}>
                    State *
                  </label>

                  <input
                    id="state"
                    name="state"
                    type="text"
                    required
                    minLength={2}
                    value={formData.state}
                    onChange={handleInputChange}
                    placeholder="Enter state"
                    className={inputClassName}
                    disabled={saving}
                  />
                </div>

                <div>
                  <label htmlFor="postalCode" className={labelClassName}>
                    Postal Code *
                  </label>

                  <input
                    id="postalCode"
                    name="postalCode"
                    type="text"
                    required
                    minLength={4}
                    maxLength={12}
                    value={formData.postalCode}
                    onChange={handleInputChange}
                    placeholder="Enter postal code"
                    className={inputClassName}
                    disabled={saving}
                  />
                </div>

                <div>
                  <label htmlFor="country" className={labelClassName}>
                    Country *
                  </label>

                  <input
                    id="country"
                    name="country"
                    type="text"
                    required
                    value={formData.country}
                    onChange={handleInputChange}
                    placeholder="Enter country"
                    className={inputClassName}
                    disabled={saving}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-orange-100 bg-orange-50 p-4">
                <input
                  type="checkbox"
                  name="isDefault"
                  checked={formData.isDefault}
                  onChange={handleInputChange}
                  disabled={saving}
                  className="mt-1 h-4 w-4 accent-orange-600"
                />

                <span>
                  <span className="block text-sm font-semibold text-gray-900">
                    Set as default address
                  </span>

                  <span className="mt-1 block text-xs text-gray-600">
                    Use this address as your preferred delivery location.
                  </span>
                </span>
              </label>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                  className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-800 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Loader2 size={17} className="animate-spin" />}

                  {saving
                    ? "Saving..."
                    : editingAddress
                      ? "Update Address"
                      : "Save Address"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteAddress && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-address-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <Trash2 size={26} />
            </div>

            <h2
              id="delete-address-title"
              className="mt-5 text-center text-xl font-bold text-gray-900"
            >
              Delete Address?
            </h2>

            <p className="mt-3 text-center text-sm leading-6 text-gray-600">
              Are you sure you want to delete the address belonging to{" "}
              <span className="font-semibold text-gray-900">
                {deleteAddress.fullName}
              </span>
              ? This action cannot be undone.
            </p>

            <div className="mt-7 flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteAddress(null)}
                disabled={deleting}
                className="flex-1 rounded-xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-800 transition hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDeleteAddress}
                disabled={deleting}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                {deleting && <Loader2 size={16} className="animate-spin" />}
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function AddressesPage() {
  return (
    <ProtectedRoute allowedRoles={["CUSTOMER"]}>
      <AddressesContent />
    </ProtectedRoute>
  );
}
