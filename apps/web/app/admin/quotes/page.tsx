import type { Metadata } from "next";

import { AdminQuotes } from "@/components/admin-quotes";
import { PageHeader } from "@/components/dashboard/primitives";

export const metadata: Metadata = { title: "Admin quotes", robots: { index: false } };

export default function AdminQuotesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Management"
        title="Quote requests"
        description="Review each customer's configuration, then move the request through its allowed statuses."
      />
      <AdminQuotes />
    </div>
  );
}
