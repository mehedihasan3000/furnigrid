import type { Metadata } from "next";

import { AdminPanel } from "@/components/admin-panel";
import { ApiStatus } from "@/components/api-status";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-14">
      <AdminPanel />
      <div className="mt-8">
        <ApiStatus />
      </div>
    </div>
  );
}
