
import type { ReactNode } from "react";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import EmployeeShell from "@/components/employee/EmployeeShell";

export default function EmployeeLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ProtectedRoute allowedRoles={["EMPLOYEE"]}>
      <EmployeeShell>{children}</EmployeeShell>
    </ProtectedRoute>
  );
}