import type { Metadata } from "next";

import { DesignDetailPanel } from "@/components/design-detail-panel";

export const metadata: Metadata = { title: "Saved design", robots: { index: false } };

type DesignPageProps = {
  params: Promise<{ id: string }>;
};

export default async function DesignPage({ params }: DesignPageProps) {
  const { id } = await params;
  return (
    <div className="mx-auto w-full max-w-4xl">
      <DesignDetailPanel designId={id} />
    </div>
  );
}
