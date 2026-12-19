"use client";

import type { Estimate, OptionGroup, Violation } from "@furnigrid/contracts";
import { create } from "zustand";

import { apiFetch } from "./api";
import { defaultSelections, type DeskSelections } from "./desk-materials";

export type ValidationStatus = "idle" | "checking" | "valid" | "invalid" | "unavailable";

export type SaveDesignResult =
  | { ok: true; designId: string; snapshotId: string }
  | { ok: false; message: string; needsSignIn?: boolean };

type LastValid = { selections: DeskSelections; estimate: Estimate };
type SavedSnapshot = { designId: string; snapshotId: string; selectionKey: string };

function selectionKeyOf(selections: DeskSelections): string {
  return JSON.stringify(
    Object.entries(selections)
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

async function postDesign(payload: {
  productId: string;
  schemaVersion: number;
  selections: DeskSelections;
  name?: string;
}): Promise<SaveDesignResult> {
  const cleanSelections = Object.fromEntries(
    Object.entries(payload.selections).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );

  const result = await apiFetch<{ designId: string; snapshotId: string }>("/api/v1/me/designs", {
    method: "POST",
    body: JSON.stringify({
      productId: payload.productId,
      schemaVersion: payload.schemaVersion,
      configuration: { selections: cleanSelections },
      ...(payload.name ? { name: payload.name } : {}),
    }),
  });

  if (result.ok) {
    return { ok: true, designId: result.data.designId, snapshotId: result.data.snapshotId };
  }

  if (result.status === 401) {
    return { ok: false, needsSignIn: true, message: "Sign in to save your design." };
  }

  if (result.status === 400) {
    const body = result.body as { violations?: Violation[] } | null;
    const reasons = (body?.violations ?? [])
      .map((violation) => violation.message ?? violation.code)
      .join(" ");
    return { ok: false, message: reasons || "That configuration cannot be saved." };
  }

  return { ok: false, message: result.message };
}

type StudioState = {
  productId: string | null;
  schemaVersion: number;
  selections: DeskSelections;
  /** Last setup the server accepted and priced, for the "revert" action. */
  lastValid: LastValid | null;
  status: ValidationStatus;
  violations: Violation[];
  /** Server-calculated price for the current selections; never summed locally. */
  estimate: Estimate | null;
  /** The most recent snapshot saved this session, for quote reuse. */
  savedSnapshot: SavedSnapshot | null;
  init: (input: { productId: string; schemaVersion: number; groups: OptionGroup[] }) => void;
  select: (groupKey: string, optionKey: string) => void;
  revert: () => void;
  /** Reopen a saved design: apply its selections and re-check them. */
  applyDesign: (selections: DeskSelections) => void;
  /** Apply an agent proposal after explicit approval and re-check it with the server. */
  applyProposal: (selections: DeskSelections) => void;
  /** Persist the current valid configuration as an immutable snapshot. */
  saveDesign: (name?: string) => Promise<SaveDesignResult>;
  /** Snapshot for a quote: reuse the just-saved one when selections still match. */
  ensureSnapshot: (name?: string) => Promise<SaveDesignResult>;
  validate: () => Promise<void>;
};

// Latest-request tracking: a slow reply for an old selection must never
// overwrite the state for a newer one.
let requestSeq = 0;
let inFlight: AbortController | null = null;

export const useStudioStore = create<StudioState>((set, get) => ({
  productId: null,
  schemaVersion: 1,
  selections: {},
  lastValid: null,
  status: "idle",
  violations: [],
  estimate: null,
  savedSnapshot: null,

  init({ productId, schemaVersion, groups }) {
    inFlight?.abort();
    const hasOptions = groups.length > 0;
    set({
      productId,
      schemaVersion,
      selections: defaultSelections(groups),
      lastValid: null,
      status: hasOptions ? "checking" : "idle",
      violations: [],
      estimate: null,
      savedSnapshot: null,
    });
    if (hasOptions) void get().validate();
  },

  select(groupKey, optionKey) {
    set((state) => ({
      selections: { ...state.selections, [groupKey]: optionKey },
      status: "checking",
    }));
    void get().validate();
  },

  revert() {
    const lastValid = get().lastValid;
    if (!lastValid) return;
    set({
      selections: lastValid.selections,
      estimate: lastValid.estimate,
      status: "valid",
      violations: [],
    });
  },

  applyDesign(selections) {
    get().applyProposal(selections);
  },

  applyProposal(selections) {
    inFlight?.abort();
    set({
      selections,
      status: "checking",
      violations: [],
      estimate: null,
      savedSnapshot: null,
    });
    void get().validate();
  },

  async saveDesign(name) {
    const { productId, schemaVersion, selections, status } = get();
    if (!productId) {
      return { ok: false, message: "The design is not ready yet." };
    }
    // Only a configuration the server just accepted may be frozen.
    if (status !== "valid") {
      return { ok: false, message: "Fix the highlighted options before saving." };
    }

    const result = await postDesign({ productId, schemaVersion, selections, name });
    if (result.ok) {
      set({
        savedSnapshot: {
          designId: result.designId,
          snapshotId: result.snapshotId,
          selectionKey: selectionKeyOf(selections),
        },
      });
    }
    return result;
  },

  async ensureSnapshot(name) {
    const { productId, schemaVersion, selections, status, savedSnapshot } = get();
    if (!productId) {
      return { ok: false, message: "The design is not ready yet." };
    }
    if (status !== "valid") {
      return { ok: false, message: "Fix the highlighted options before requesting a quote." };
    }

    const key = selectionKeyOf(selections);
    if (savedSnapshot && savedSnapshot.selectionKey === key) {
      return { ok: true, designId: savedSnapshot.designId, snapshotId: savedSnapshot.snapshotId };
    }

    const result = await postDesign({ productId, schemaVersion, selections, name });
    if (result.ok) {
      set({
        savedSnapshot: {
          designId: result.designId,
          snapshotId: result.snapshotId,
          selectionKey: key,
        },
      });
    }
    return result;
  },

  /**
   * One round trip: `/pricing/estimate` validates first and then prices, so a
   * valid reply carries both the validity verdict and the authoritative total.
   * On anything but a valid reply the estimate is cleared rather than showing a
   * stale number for different selections.
   */
  async validate() {
    const { productId, schemaVersion, selections } = get();
    if (!productId) return;

    const seq = ++requestSeq;
    inFlight?.abort();
    inFlight = new AbortController();

    const cleanSelections = Object.fromEntries(
      Object.entries(selections).filter((entry): entry is [string, string] => Boolean(entry[1])),
    );

    const result = await apiFetch<Estimate>("/api/v1/pricing/estimate", {
      method: "POST",
      body: JSON.stringify({
        productId,
        schemaVersion,
        configuration: { selections: cleanSelections },
      }),
      signal: inFlight.signal,
    });

    if (seq !== requestSeq) return;

    if (result.ok) {
      set({
        status: "valid",
        violations: [],
        estimate: result.data,
        lastValid: { selections, estimate: result.data },
      });
      return;
    }

    if (result.status === 400) {
      const body = result.body as { violations?: Violation[] } | null;
      set({ status: "invalid", violations: body?.violations ?? [], estimate: null });
      return;
    }

    if (result.status === 404) {
      set({
        status: "invalid",
        estimate: null,
        violations: [{ code: "PRODUCT_NOT_FOUND", message: "This piece is no longer available." }],
      });
      return;
    }

    // Rate limits, cold starts, offline: keep the local preview honest about it.
    set({ status: "unavailable", violations: [], estimate: null });
  },
}));
