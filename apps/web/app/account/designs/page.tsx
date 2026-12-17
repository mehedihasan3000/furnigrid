import type { Metadata } from "next";

import { DesignsPanel } from "@/components/designs-panel";

export const metadata: Metadata = { title: "Saved designs" };

export default function DesignsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-14">
      <DesignsPanel />
    </div>
  );
}
