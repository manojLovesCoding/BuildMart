"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, type UserRole } from "@/context/AuthContext";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
}

const getDashboardPath = (role: UserRole): string => {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "MANAGER":
      return "/manager";
    case "EMPLOYEE":
      return "/employee";
    case "CUSTOMER":
      return "/dashboard";
    default:
      return "/";
  }
};

export default function ProtectedRoute({
  children,
  allowedRoles,
}: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <div className="text-center" role="status" aria-live="polite">
          <div
            className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-orange-200 border-t-orange-600"
            aria-hidden="true"
          />
          <p className="mt-4 text-sm font-medium text-gray-500">
            Checking your account...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const dashboardPath = getDashboardPath(user.role);

    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
            <span className="text-2xl font-bold" aria-hidden="true">
              !
            </span>
          </div>

          <h1 className="mt-5 text-2xl font-bold text-gray-900">
            Access denied
          </h1>

          <p className="mt-3 text-sm leading-6 text-gray-500">
            You do not have permission to access this page. Your account does
            not have the required role.
          </p>

          <Link
            href={dashboardPath}
            className="mt-6 inline-flex rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            Return to your dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
