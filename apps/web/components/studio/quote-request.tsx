"use client";

import { formatPkr, type QuoteDetail } from "@furnigrid/contracts";
import Link from "next/link";
import { useState } from "react";

import { apiFetch } from "@/lib/api";
import { quoteStatusLabel, quoteStatusTone } from "@/lib/quote";
import { useStudioStore } from "@/lib/studio-store";

type Phase = "closed" | "form" | "review" | "submitting" | "submitted";

type Draft = {
  fullName: string;
  phone: string;
  city: string;
  email: string;
  notes: string;
};

type FormError = { message: string; needsSignIn?: boolean };

const EMPTY_DRAFT: Draft = { fullName: "", phone: "", city: "", email: "", notes: "" };

const inputClass =
  "min-h-11 w-full rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink outline-none placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `quote-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Quote request form (FR-QUOTE-01..04, FR-NOTIFY-01).
 *
 * Submitting takes a deliberate two-step path: fill the contact details, review
 * the request with the server's PKR total, then press "Submit quote request".
 * The idempotency key is minted once for the attempt and reused on retries, so
 * a double click or network retry can never create two quotes. The current
 * configuration is frozen as a snapshot through the design route first, so the
 * quote always points at a server-validated configuration and estimate.
 */
export function QuoteRequest() {
  const estimate = useStudioStore((state) => state.estimate);
  const status = useStudioStore((state) => state.status);
  const ensureSnapshot = useStudioStore((state) => state.ensureSnapshot);

  const [phase, setPhase] = useState<Phase>("closed");
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [error, setError] = useState<FormError | null>(null);
  const [submitted, setSubmitted] = useState<QuoteDetail | null>(null);

  const ready = status === "valid" && Boolean(estimate);

  function update(field: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function openForm() {
    setDraft(EMPTY_DRAFT);
    setError(null);
    setSubmitted(null);
    setIdempotencyKey(newIdempotencyKey());
    setPhase("form");
  }

  function close() {
    setPhase("closed");
    setError(null);
  }

  async function submit() {
    if (!idempotencyKey || !ready) return;
    setError(null);
    setPhase("submitting");

    const contact = {
      fullName: draft.fullName.trim(),
      phone: draft.phone.trim(),
      city: draft.city.trim(),
      ...(draft.email.trim() ? { email: draft.email.trim() } : {}),
    };
    const notes = draft.notes.trim();

    const snapshot = await ensureSnapshot(`Quote for ${contact.fullName}`.slice(0, 120));
    if (!snapshot.ok) {
      setError({ message: snapshot.message, needsSignIn: snapshot.needsSignIn });
      setPhase("review");
      return;
    }

    const result = await apiFetch<QuoteDetail>("/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        snapshotId: snapshot.snapshotId,
        contact,
        ...(notes ? { notes } : {}),
      }),
    });

    if (result.ok) {
      setSubmitted(result.data);
      setPhase("submitted");
      return;
    }

    const body = result.body as {
      error?: { details?: { message?: string }[] };
    } | null;
    const details = (body?.error?.details ?? [])
      .map((detail) => detail.message)
      .filter((message): message is string => Boolean(message));
    setError({
      message: details.length > 0 ? details.join(" ") : result.message,
      needsSignIn: result.status === 401,
    });
    setPhase("review");
  }

  return (
    <div className="mt-4 border-t border-line pt-4">
      {phase === "closed" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink">Ready to ask for a final price?</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              Send this exact configuration and estimate to the FurniGrid team.
            </p>
          </div>
          <button
            type="button"
            onClick={openForm}
            disabled={!ready}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-ink px-4 text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-canvas disabled:cursor-not-allowed disabled:opacity-50"
          >
            Request a quote
          </button>
        </div>
      ) : null}

      {phase === "form" ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            setPhase("review");
          }}
          className="motion-panel space-y-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-semibold text-ink">Quote request details</p>
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-[11px] text-muted underline transition-colors hover:text-ink"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-medium text-muted">Full name</span>
              <input
                name="fullName"
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
                value={draft.fullName}
                onChange={(event) => update("fullName", event.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-muted">Phone</span>
              <input
                name="phone"
                required
                maxLength={20}
                autoComplete="tel"
                placeholder="+92 300 1234567"
                value={draft.phone}
                onChange={(event) => update("phone", event.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-muted">City</span>
              <input
                name="city"
                required
                minLength={2}
                maxLength={80}
                autoComplete="address-level2"
                placeholder="Lahore"
                value={draft.city}
                onChange={(event) => update("city", event.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-muted">Email (optional)</span>
              <input
                name="email"
                type="email"
                maxLength={200}
                autoComplete="email"
                value={draft.email}
                onChange={(event) => update("email", event.target.value)}
                className={`mt-1 ${inputClass}`}
              />
            </label>
          </div>
          <label className="block">
            <span className="text-[11px] font-medium text-muted">Notes (optional)</span>
            <textarea
              name="notes"
              rows={2}
              maxLength={1000}
              value={draft.notes}
              onChange={(event) => update("notes", event.target.value)}
              className={`mt-1 ${inputClass}`}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-4 text-xs font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Review quote request
            </button>
            <span className="text-[11px] text-muted">Nothing is sent until you confirm.</span>
          </div>
        </form>
      ) : null}

      {phase === "review" || phase === "submitting" ? (
        <div className="motion-panel space-y-3">
          <p className="text-xs font-semibold text-ink">Confirm your quote request</p>
          <dl className="space-y-1.5 rounded-xl border border-line bg-canvas/60 p-3 text-xs">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Contact</dt>
              <dd className="min-w-0 break-words text-right text-ink">
                {draft.fullName.trim()} · {draft.phone.trim()} · {draft.city.trim()}
                {draft.email.trim() ? ` · ${draft.email.trim()}` : ""}
              </dd>
            </div>
            {draft.notes.trim() ? (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Notes</dt>
                <dd className="min-w-0 break-words text-right text-ink">{draft.notes.trim()}</dd>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between gap-4 border-t border-line pt-1.5">
              <dt className="font-semibold text-ink">Estimated total</dt>
              <dd className="font-semibold tabular-nums text-ink">
                {estimate ? formatPkr(estimate.totalMinor) : "Unavailable"}
              </dd>
            </div>
          </dl>

          {!ready ? (
            <p role="status" className="text-[11px] leading-relaxed text-muted">
              The studio is re-checking these options with the server. Wait for a valid estimate
              before submitting.
            </p>
          ) : (
            <p className="text-[11px] leading-relaxed text-muted">
              Submitting freezes this configuration and its PKR estimate as a snapshot. Final
              pricing is confirmed through the quote process.
            </p>
          )}

          {error ? (
            <p role="alert" className="text-[11px] leading-relaxed text-danger">
              {error.message}{" "}
              {error.needsSignIn ? (
                <Link href="/login" className="inline-flex min-h-11 items-center underline">
                  Sign in
                </Link>
              ) : null}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void submit()}
              disabled={phase === "submitting" || !ready}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-4 text-xs font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {phase === "submitting" ? "Submitting..." : "Submit quote request"}
            </button>
            <button
              type="button"
              onClick={() => setPhase("form")}
              disabled={phase === "submitting"}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze disabled:opacity-50"
            >
              Back to edit
            </button>
          </div>
        </div>
      ) : null}

      {phase === "submitted" && submitted ? (
        <div className="motion-panel">
          <p role="status" className="text-xs font-semibold text-success">
            Quote request received.
          </p>
          <dl className="mt-2 space-y-1.5 text-xs">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Reference</dt>
              <dd className="font-mono font-semibold tracking-wide text-ink">
                {submitted.reference}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Status</dt>
              <dd>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${quoteStatusTone(submitted.status)}`}
                >
                  {quoteStatusLabel(submitted.status)} ({submitted.status})
                </span>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Estimated total</dt>
              <dd className="font-semibold tabular-nums text-ink">
                {formatPkr(submitted.totalMinor)}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Keep this reference for your records. Follow its status in{" "}
            <Link
              href={`/account/quotes/${submitted.id}`}
              className="inline-flex min-h-11 items-center underline hover:text-ink"
            >
              your quote requests
            </Link>
            .
          </p>
          <button
            type="button"
            onClick={openForm}
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze"
          >
            Start another request
          </button>
        </div>
      ) : null}
    </div>
  );
}
