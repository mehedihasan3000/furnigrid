import type { Metadata } from "next";

import { AdminProducts } from "@/components/admin-products";
import { PageHeader } from "@/components/dashboard/primitives";

export const metadata: Metadata = { title: "Admin catalogue", robots: { index: false } };

export default function AdminProductsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Management"
        title="Catalogue"
        description="Edit products, option groups, options, and PKR adjustments. Every change is written through the admin API."
      />
      <AdminProducts />
    </div>
  );
}
