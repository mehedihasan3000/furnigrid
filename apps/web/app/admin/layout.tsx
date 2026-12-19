import type { ReactNode } from "react";

import { AdminDashboardLayout } from "@/components/dashboard/admin-layout";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminDashboardLayout>{children}</AdminDashboardLayout>;
}
