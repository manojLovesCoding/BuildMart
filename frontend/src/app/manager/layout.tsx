
import type { ReactNode } from "react";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import ManagerShell from "@/components/manager/ManagerShell";

export default function ManagerLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ProtectedRoute allowedRoles={["MANAGER"]}>
      <ManagerShell>{children}</ManagerShell>
    </ProtectedRoute>
  );
}