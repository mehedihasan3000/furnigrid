import type { Metadata } from "next";

import { QuoteDetailPanel } from "@/components/quote-detail-panel";

export const metadata: Metadata = { title: "Quote request", robots: { index: false } };

type QuotePageProps = {
  params: Promise<{ id: string }>;
};

export default async function QuotePage({ params }: QuotePageProps) {
  const { id } = await params;
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6">
      <QuoteDetailPanel quoteId={id} />
    </div>
  );
}
