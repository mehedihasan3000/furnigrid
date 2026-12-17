import type { Metadata } from "next";

import { QuoteDetailPanel } from "@/components/quote-detail-panel";

export const metadata: Metadata = { title: "Quote request", robots: { index: false } };

type QuotePageProps = {
  params: Promise<{ id: string }>;
};

export default async function QuotePage({ params }: QuotePageProps) {
  const { id } = await params;
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-14">
      <QuoteDetailPanel quoteId={id} />
    </div>
  );
}
