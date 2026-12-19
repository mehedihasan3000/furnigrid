import type { Metadata } from "next";

import { DesignsPanel } from "@/components/designs-panel";

export const metadata: Metadata = { title: "Saved designs" };

export default function DesignsPage() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <DesignsPanel />
    </div>
  );
}
