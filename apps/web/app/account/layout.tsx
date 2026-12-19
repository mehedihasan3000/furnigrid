import type { ReactNode } from "react";

import { CustomerDashboardLayout } from "@/components/dashboard/customer-layout";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <CustomerDashboardLayout>{children}</CustomerDashboardLayout>;
}
