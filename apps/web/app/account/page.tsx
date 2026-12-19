import type { Metadata } from "next";

import { CustomerOverview } from "@/components/dashboard/customer-overview";

export const metadata: Metadata = { title: "Overview" };

export default function AccountPage() {
  return <CustomerOverview />;
}
