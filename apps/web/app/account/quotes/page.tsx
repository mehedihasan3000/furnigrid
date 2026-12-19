import type { Metadata } from "next";

import { QuotesPanel } from "@/components/quotes-panel";

export const metadata: Metadata = { title: "Quote requests", robots: { index: false } };

export default function QuotesPage() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <QuotesPanel />
    </div>
  );
}
