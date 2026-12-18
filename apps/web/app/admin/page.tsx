import type { Metadata } from "next";

import { AdminPanel } from "@/components/admin-panel";
import { ApiStatus } from "@/components/api-status";

export const metadata: Metadata = { title: "Admin workspace", robots: { index: false } };

export default function AdminPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
      <AdminPanel />
      <div className="mt-10">
        <ApiStatus />
      </div>
    </div>
  );
}
