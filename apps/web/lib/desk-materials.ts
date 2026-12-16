import type { OptionGroup } from "@furnigrid/contracts";

/**
 * Visual bindings for the seeded Executive Desk GLB.
 *
 * The source of truth is `docs/3D_ASSET_PLAN.md` §7 plus the `ModelBinding`
 * rows in `packages/database/prisma/seed.ts`. The browser needs the material
 * names, colours, and drawer nodes to drive the scene, so they are mirrored
 * here - keep this file in step with the seed when the asset changes.
 *
 * Note: the wood tone is split across TWO materials after dedup. Updating only
 * one of them leaves a single drawer in the old colour.
 */
export const WOOD_MATERIALS = ["WoodExecutiveDesk1", "Wood1Drawer6_ExecutiveDesk1"] as const;

export const METAL_MATERIAL = "Metal1Drawer6_ExecutiveDesk1";

export const DRAWER_NODES = [
  "Drawer1_ExecutiveDesk1",
  "Drawer2_ExecutiveDesk1",
  "Drawer3_ExecutiveDesk1",
  "Drawer4_ExecutiveDesk1",
  "Drawer5_ExecutiveDesk1",
  "Drawer6_ExecutiveDesk1",
  "Drawer7_ExecutiveDesk1",
] as const;

export type FinishStyle = { color: string; roughness: number };

export const FINISH_STYLES: Record<string, FinishStyle> = {
  sheesham: { color: "#6E4A2F", roughness: 0.45 },
  walnut: { color: "#4E342E", roughness: 0.4 },
  oak: { color: "#B08A5A", roughness: 0.5 },
  black: { color: "#262626", roughness: 0.38 },
};

export type HardwareStyle = { color: string; metallic: number; roughness: number };

export const HARDWARE_STYLES: Record<string, HardwareStyle> = {
  brass: { color: "#C9A227", metallic: 0.9, roughness: 0.3 },
  black: { color: "#1F1F1F", metallic: 0.6, roughness: 0.45 },
  steel: { color: "#C0C4C8", metallic: 1, roughness: 0.25 },
};

/** One swatch colour for any option key, reused by the static lists. */
export function swatchColor(optionKey: string): string | undefined {
  return FINISH_STYLES[optionKey]?.color ?? HARDWARE_STYLES[optionKey]?.color;
}

export type DeskSelections = Record<string, string | undefined>;

/** The visible drawer count for a storage option key. */
export function drawerCount(storageKey: string | undefined): number {
  return storageKey === "seven_drawers" ? DRAWER_NODES.length : 3;
}

/** First option of every group: the seeded default configuration. */
export function defaultSelections(groups: OptionGroup[]): DeskSelections {
  const first = (key: string) => groups.find((group) => group.key === key)?.options[0]?.key;
  return {
    finish: first("finish"),
    hardware: first("hardware"),
    storage: first("storage"),
  };
}
