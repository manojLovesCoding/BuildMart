
"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  ShoppingBag,
  Package,
  MapPin,
  UserRound,
  LogOut,
  ArrowRight,
  ShoppingCart,
  ShieldCheck,
} from "lucide-react";

import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";

const dashboardCards = [
  {
    title: "My Orders",
    description: "View and track your purchases.",
    icon: Package,
    href: "/orders",
    status: "View orders",
  },
  {
    title: "My Addresses",
    description: "Manage your delivery addresses.",
    icon: MapPin,
    href: "/addresses",
    status: "Manage",
  },
  {
    title: "My Profile",
    description: "Manage your personal information.",
    icon: UserRound,
    href: "/profile",
    status: "View profile",
  },
];

function CustomerDashboardContent() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const [loggingOut, setLoggingOut] = useState(false);
  const logoutInProgressRef = useRef(false);

  const handleLogout = async () => {
    if (logoutInProgressRef.current) return;

    logoutInProgressRef.current = true;

    try {
      setLoggingOut(true);

      await logout();

      toast.success("You have been logged out successfully.");
      router.replace("/login");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to log out",
      );
    } finally {
      logoutInProgressRef.current = false;
      setLoggingOut(false);
    }
  };

  const isActive = user?.isActive !== false;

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

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-gray-900">
                {user?.name}
              </p>

              <p className="text-xs text-gray-500">Customer account</p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              aria-label={loggingOut ? "Logging out" : "Log out"}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogOut size={17} />

              <span>{loggingOut ? "Logging out..." : "Logout"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Dashboard content */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Welcome section */}
        <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-orange-600 to-orange-500 p-7 text-white shadow-lg sm:p-10">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-orange-100">
                CUSTOMER DASHBOARD
              </p>

              <h1 className="mt-3 text-3xl font-bold sm:text-4xl">
                Welcome, {user?.name}!
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-6 text-orange-100 sm:text-base">
                Welcome to BuildMart. Explore quality hardware and building
                materials for your next project.
              </p>
            </div>

            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <ShoppingBag size={42} />
            </div>
          </div>

          <Link
            href="/"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-orange-700 transition hover:bg-orange-50"
          >
            Start shopping
            <ArrowRight size={17} />
          </Link>
        </section>

        {/* Account information */}
        <section className="mt-8">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-gray-900">
              Account overview
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Your BuildMart account information.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {/* Personal details */}
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-orange-50 p-3 text-orange-600">
                  <UserRound size={22} />
                </div>

                <div>
                  <h3 className="font-bold text-gray-900">
                    Personal details
                  </h3>

                  <p className="text-xs text-gray-500">
                    Your registered information
                  </p>
                </div>
              </div>

              <div className="mt-6 space-y-4">
                <div>
                  <p className="text-xs text-gray-400">Full name</p>
                  <p className="mt-1 font-medium text-gray-800">
                    {user?.name}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-400">Email address</p>
                  <p className="mt-1 break-all font-medium text-gray-800">
                    {user?.email}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-400">Phone number</p>
                  <p className="mt-1 font-medium text-gray-800">
                    {user?.phone || "Not provided"}
                  </p>
                </div>
              </div>
            </div>

            {/* Account status */}
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-green-50 p-3 text-green-600">
                  <ShieldCheck size={22} />
                </div>

                <div>
                  <h3 className="font-bold text-gray-900">
                    Account status
                  </h3>

                  <p className="text-xs text-gray-500">
                    Your account access details
                  </p>
                </div>
              </div>

              <div className="mt-6 space-y-5">
                <div>
                  <p className="text-xs text-gray-400">Account role</p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {user?.role}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-400">Account status</p>

                  <span
                    className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                      isActive
                        ? "bg-green-50 text-green-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isActive ? "bg-green-500" : "bg-red-500"
                      }`}
                    />

                    {isActive ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Customer features */}
        <section className="mt-9">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-gray-900">Your account</h2>

            <p className="mt-1 text-sm text-gray-500">
              Manage your shopping activities.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {dashboardCards.map((card) => {
              const Icon = card.icon;

              return (
                <Link
                  key={card.title}
                  href={card.href}
                  className="group rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-orange-200 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <div className="rounded-xl bg-orange-50 p-3 text-orange-600 transition group-hover:bg-orange-100">
                      <Icon size={23} />
                    </div>

                    <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700">
                      {card.status}
                    </span>
                  </div>

                  <h3 className="mt-5 font-bold text-gray-900">
                    {card.title}
                  </h3>

                  <p className="mt-2 text-sm text-gray-500">
                    {card.description}
                  </p>

                  <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-orange-600">
                    Open

                    <ArrowRight
                      size={16}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Shopping prompt */}
        <section className="mt-8 flex flex-col gap-4 rounded-2xl border border-orange-100 bg-orange-50 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-white p-3 text-orange-600">
              <ShoppingCart size={25} />
            </div>

            <div>
              <h3 className="font-bold text-gray-900">
                Ready for your next project?
              </h3>

              <p className="mt-1 text-sm text-gray-600">
                Browse our collection of building materials.
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            Explore products
            <ArrowRight size={17} />
          </Link>
        </section>
      </div>
    </main>
  );
}

export default function CustomerDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["CUSTOMER"]}>
      <CustomerDashboardContent />
    </ProtectedRoute>
  );
}
