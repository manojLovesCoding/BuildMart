"use client";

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
} from "lucide-react";

import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";

function ProfileContent() {
  const { user } = useAuth();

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
            View your personal information and account details.
          </p>
        </div>

        {/* Profile card */}
        <section className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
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
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  Personal Information
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  Your registered account details.
                </p>
              </div>

              <div className="rounded-xl bg-orange-50 p-3 text-orange-600">
                <UserRound size={22} />
              </div>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              {/* Full name */}
              <div className="rounded-2xl border border-gray-100 bg-stone-50 p-5">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-orange-100 p-2 text-orange-600">
                    <UserRound size={19} />
                  </div>

                  <p className="text-sm font-medium text-gray-500">Full Name</p>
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

          <div className="flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-orange-50 p-3 text-orange-600">
                <Pencil size={23} />
              </div>

              <div>
                <h3 className="font-bold text-gray-900">Edit Profile</h3>

                <p className="mt-1 text-sm text-gray-500">
                  Profile editing will be available soon.
                </p>
              </div>
            </div>
          </div>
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
