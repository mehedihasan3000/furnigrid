import type { Metadata } from "next";

import { AdminOverview } from "@/components/dashboard/admin-overview";

export const metadata: Metadata = { title: "Admin overview", robots: { index: false } };

export default function AdminPage() {
  return <AdminOverview />;
}
