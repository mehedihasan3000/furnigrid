"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function RefreshButton({ label = "Try again" }: { label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={pending}
      className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-4 text-sm font-semibold text-canvas transition-colors hover:bg-forest disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Checking..." : label}
    </button>
  );
}
