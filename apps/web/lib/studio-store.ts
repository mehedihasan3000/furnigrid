"use client";

import type { Estimate, OptionGroup, Violation } from "@furnigrid/contracts";
import { create } from "zustand";

import { apiFetch } from "./api";
import { defaultSelections, type DeskSelections } from "./desk-materials";

export type ValidationStatus = "idle" | "checking" | "valid" | "invalid" | "unavailable";

type LastValid = { selections: DeskSelections; estimate: Estimate };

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
  init: (input: { productId: string; schemaVersion: number; groups: OptionGroup[] }) => void;
  select: (groupKey: string, optionKey: string) => void;
  revert: () => void;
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

  init({ productId, schemaVersion, groups }) {
    inFlight?.abort();
    set({
      productId,
      schemaVersion,
      selections: defaultSelections(groups),
      lastValid: null,
      status: "checking",
      violations: [],
      estimate: null,
    });
    void get().validate();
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
