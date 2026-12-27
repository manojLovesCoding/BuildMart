"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Tags,
  Warehouse,
  Users,
  UserCog,
  Truck,
  ClipboardList,
  BarChart3,
  Settings,
  Menu,
  X,
  LogOut,
  Store,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const navigation = [
  {
    label: "Dashboard",
    href: "/admin",
    icon: LayoutDashboard,
    available: true,
  },
  {
    label: "Orders",
    href: "/admin/orders",
    icon: ShoppingBag,
    available: true,
  },
  {
    label: "Products",
    href: "/admin/products",
    icon: Package,
    available: true,
  },
  {
    label: "Categories",
    href: "/admin/categories",
    icon: Tags,
    available: true,
  },
  {
    label: "Inventory",
    href: "/admin/inventory",
    icon: Warehouse,
    available: true,
  },
  {
    label: "Customers",
    href: "/admin/customers",
    icon: Users,
    available: true,
  },
  {
    label: "Staff",
    href: "/admin/staff",
    icon: UserCog,
    available: true,
  },
  {
    label: "Suppliers",
    href: "/admin/suppliers",
    icon: Truck,
    available: true,
  },
  {
    label: "Purchases",
    href: "/admin/purchases",
    icon: ClipboardList,
    available: true,
  },
  {
    label: "Reports",
    href: "/admin/reports",
    icon: BarChart3,
    available: true,
  },
  {
    label: "Settings",
    href: "/admin/settings",
    icon: Settings,
    available: true,
  },
];

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      await logout();
      router.replace("/login");
    } catch {
      setLoggingOut(false);
    }
  };

  const isActiveRoute = (href: string) => {
    if (href === "/admin") {
      return pathname === "/admin";
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const currentPage =
    navigation.find((item) => item.available && isActiveRoute(item.href))
      ?.label || "Dashboard";

  return (
    <div className="min-h-screen bg-stone-100">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-stone-950 text-white transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
      >
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
          <Link
            href="/admin"
            className="flex items-center gap-3"
            onClick={() => setSidebarOpen(false)}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600">
              <Store size={22} />
            </div>

            <div>
              <p className="text-xl font-bold tracking-tight">BuildMart</p>
              <p className="text-xs text-stone-400">Administration</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-stone-400 hover:bg-white/10 lg:hidden"
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-5 pb-3 pt-7">
          <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">
            Main Menu
          </p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-4">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = isActiveRoute(item.href);

            if (!item.available) {
              return (
                <div
                  key={item.href}
                  title="Coming soon"
                  className="flex cursor-not-allowed items-center justify-between rounded-xl px-4 py-3 text-sm text-stone-500"
                >
                  <span className="flex items-center gap-3">
                    <Icon size={19} />
                    {item.label}
                  </span>
                  <span className="text-[10px] text-stone-600">Soon</span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                  active
                    ? "bg-orange-600 text-white shadow-lg shadow-orange-950/30"
                    : "text-stone-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon size={19} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-600 font-bold">
              {user?.name?.charAt(0).toUpperCase() || "A"}
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {user?.name || "Administrator"}
              </p>
              <p className="text-xs text-stone-400">Administrator</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-stone-400 transition hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
          >
            <LogOut size={18} />
            {loggingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-72">
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-stone-200 bg-white/95 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>

            <div>
              <h1 className="text-lg font-bold text-stone-900">
                {currentPage}
              </h1>
              <p className="hidden text-xs text-stone-500 sm:block">
                Manage your BuildMart business
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-stone-800">
                {user?.name}
              </p>
              <p className="text-xs text-stone-500">{user?.email}</p>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-700">
              {user?.name?.charAt(0).toUpperCase() || "A"}
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
