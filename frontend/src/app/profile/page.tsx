"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  UserRound,
  Mail,
  Phone,
  ShieldCheck,
  ArrowLeft,
  MapPin,
  Pencil,
  X,
  Save,
  Loader2,
} from "lucide-react";
import { toast } from "react-toastify";

import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";

interface ProfileUpdateResponse {
  success: boolean;
  message: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
    isActive: boolean;
    createdAt: string;
  };
}

function ProfileContent() {
  const { user, refreshUser } = useAuth();

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
  });

  const handleEdit = () => {
    setFormData({
      name: user?.name || "",
      phone: user?.phone || "",
    });

    setIsEditing(true);
  };

  const handleCancel = () => {
    setFormData({
      name: user?.name || "",
      phone: user?.phone || "",
    });

    setIsEditing(false);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (isSaving) return;

    const trimmedName = formData.name.trim();
    const trimmedPhone = formData.phone.trim();

    if (trimmedName.length < 2) {
      toast.error("Name must contain at least 2 characters.");
      return;
    }

    if (trimmedPhone.length > 20) {
      toast.error("Phone number cannot exceed 20 characters.");
      return;
    }

    try {
      setIsSaving(true);

      const response = await apiRequest<ProfileUpdateResponse>("/profile", {
        method: "PUT",
        body: JSON.stringify({
          name: trimmedName,
          phone: trimmedPhone || null,
        }),
      });

      if (!response.success) {
        throw new Error(response.message || "Unable to update profile.");
      }

      // Refresh shared authentication state with updated profile details
      await refreshUser();

      toast.success(response.message || "Profile updated successfully!");

      setIsEditing(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to update profile.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const inputClassName =
    "w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-gray-100";

  return (
    <main className="min-h-screen bg-stone-100">
      {/* Header */}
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

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page heading */}
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-orange-600">
            My Account
          </p>

          <h1 className="mt-2 text-3xl font-bold text-gray-900">My Profile</h1>

          <p className="mt-2 text-sm text-gray-500">
            View and manage your personal information and account details.
          </p>
        </div>

        {/* Profile card */}
        <section className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          {/* Profile header */}
          <div className="bg-gradient-to-r from-orange-600 to-orange-500 px-6 py-8 text-white sm:px-8">
            <div className="flex flex-col items-center gap-5 sm:flex-row">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white/20 text-white">
                <UserRound size={42} />
              </div>

              <div className="text-center sm:text-left">
                <h2 className="text-2xl font-bold">
                  {user?.name || "Customer"}
                </h2>

                <p className="mt-1 text-sm text-orange-100">{user?.email}</p>

                <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                  <ShieldCheck size={14} />
                  Customer Account
                </span>
              </div>
            </div>
          </div>

          {/* Personal information */}
          <div className="p-6 sm:p-8">
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  Personal Information
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  Your registered account details.
                </p>
              </div>

              {!isEditing && (
                <button
                  type="button"
                  onClick={handleEdit}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
                >
                  <Pencil size={17} />
                  Edit Profile
                </button>
              )}
            </div>

            {isEditing ? (
              /* Edit profile form */
              <form onSubmit={handleSave} className="space-y-6">
                <div className="grid gap-6 sm:grid-cols-2">
                  {/* Full name */}
                  <div>
                    <label
                      htmlFor="name"
                      className="mb-2 block text-sm font-semibold text-gray-800"
                    >
                      Full Name
                    </label>

                    <div className="relative">
                      <UserRound
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                      />

                      <input
                        id="name"
                        name="name"
                        type="text"
                        value={formData.name}
                        onChange={handleChange}
                        placeholder="Enter your full name"
                        className={`${inputClassName} pl-11`}
                        minLength={2}
                        maxLength={100}
                        required
                        disabled={isSaving}
                      />
                    </div>
                  </div>

                  {/* Phone */}
                  <div>
                    <label
                      htmlFor="phone"
                      className="mb-2 block text-sm font-semibold text-gray-800"
                    >
                      Phone Number
                    </label>

                    <div className="relative">
                      <Phone
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                      />

                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={handleChange}
                        placeholder="Enter your phone number"
                        className={`${inputClassName} pl-11`}
                        maxLength={20}
                        disabled={isSaving}
                      />
                    </div>
                  </div>

                  {/* Email - read only */}
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="email"
                      className="mb-2 block text-sm font-semibold text-gray-800"
                    >
                      Email Address
                    </label>

                    <div className="relative">
                      <Mail
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                      />

                      <input
                        id="email"
                        type="email"
                        value={user?.email || ""}
                        readOnly
                        disabled
                        className={`${inputClassName} cursor-not-allowed pl-11`}
                      />
                    </div>

                    <p className="mt-2 text-xs text-gray-500">
                      Email address cannot be changed here.
                    </p>
                  </div>
                </div>

                {/* Form actions */}
                <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-6 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={isSaving}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <X size={17} />
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save size={17} />
                        Save Changes
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              /* Profile details */
              <div className="grid gap-6 sm:grid-cols-2">
                {/* Full name */}
                <div className="rounded-2xl border border-gray-100 bg-stone-50 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-orange-100 p-2 text-orange-600">
                      <UserRound size={19} />
                    </div>

                    <p className="text-sm font-medium text-gray-500">
                      Full Name
                    </p>
                  </div>

                  <p className="mt-4 break-words font-semibold text-gray-900">
                    {user?.name || "Not provided"}
                  </p>
                </div>

                {/* Email */}
                <div className="rounded-2xl border border-gray-100 bg-stone-50 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-orange-100 p-2 text-orange-600">
                      <Mail size={19} />
                    </div>

                    <p className="text-sm font-medium text-gray-500">
                      Email Address
                    </p>
                  </div>

                  <p className="mt-4 break-all font-semibold text-gray-900">
                    {user?.email || "Not provided"}
                  </p>
                </div>

                {/* Phone */}
                <div className="rounded-2xl border border-gray-100 bg-stone-50 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-orange-100 p-2 text-orange-600">
                      <Phone size={19} />
                    </div>

                    <p className="text-sm font-medium text-gray-500">
                      Phone Number
                    </p>
                  </div>

                  <p className="mt-4 font-semibold text-gray-900">
                    {user?.phone || "Not provided"}
                  </p>
                </div>

                {/* Role */}
                <div className="rounded-2xl border border-gray-100 bg-stone-50 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-green-100 p-2 text-green-600">
                      <ShieldCheck size={19} />
                    </div>

                    <p className="text-sm font-medium text-gray-500">
                      Account Role
                    </p>
                  </div>

                  <p className="mt-4 font-semibold text-gray-900">
                    {user?.role || "CUSTOMER"}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Account status */}
          <div className="border-t border-gray-100 bg-white px-6 py-6 sm:px-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-gray-900">Account Status</h3>

                <p className="mt-1 text-sm text-gray-500">
                  Current status of your BuildMart account.
                </p>
              </div>

              <span
                className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold ${
                  user?.isActive === false
                    ? "bg-red-50 text-red-700"
                    : "bg-green-50 text-green-700"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    user?.isActive === false ? "bg-red-500" : "bg-green-500"
                  }`}
                />

                {user?.isActive === false ? "Inactive" : "Active"}
              </span>
            </div>
          </div>
        </section>

        {/* Quick links */}
        <section className="mt-8 grid gap-5 sm:grid-cols-2">
          <Link
            href="/addresses"
            className="group flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-orange-200 hover:shadow-md"
          >
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-orange-50 p-3 text-orange-600">
                <MapPin size={23} />
              </div>

              <div>
                <h3 className="font-bold text-gray-900">My Addresses</h3>

                <p className="mt-1 text-sm text-gray-500">
                  Manage your delivery addresses.
                </p>
              </div>
            </div>

            <ArrowLeft
              size={19}
              className="rotate-180 text-gray-400 transition group-hover:text-orange-600"
            />
          </Link>

          <button
            type="button"
            onClick={handleEdit}
            className="group flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-1 hover:border-orange-200 hover:shadow-md"
          >
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-orange-50 p-3 text-orange-600">
                <Pencil size={23} />
              </div>

              <div>
                <h3 className="font-bold text-gray-900">Edit Profile</h3>

                <p className="mt-1 text-sm text-gray-500">
                  Update your personal information.
                </p>
              </div>
            </div>

            <ArrowLeft
              size={19}
              className="rotate-180 text-gray-400 transition group-hover:text-orange-600"
            />
          </button>
        </section>
      </div>
    </main>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute allowedRoles={["CUSTOMER"]}>
      <ProfileContent />
    </ProtectedRoute>
  );
}
