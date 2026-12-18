import type { Metadata } from "next";

import { DesignDetailPanel } from "@/components/design-detail-panel";

export const metadata: Metadata = { title: "Saved design", robots: { index: false } };

type DesignPageProps = {
  params: Promise<{ id: string }>;
};

export default async function DesignPage({ params }: DesignPageProps) {
  const { id } = await params;
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6">
      <DesignDetailPanel designId={id} />
    </div>
  );
}
