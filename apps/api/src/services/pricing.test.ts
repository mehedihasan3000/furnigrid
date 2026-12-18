import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Configuration } from "@furnigrid/contracts";

import { HttpError } from "../lib/http-error.js";
import { calculateEstimate } from "./pricing.js";
import type { ConfigurableProduct } from "./validation.js";

const PRICED_AT = "2026-12-18T10:00:00.000Z";

function fixtureProduct(overrides: { basePriceMinor?: number; priceRuleVersion?: number } = {}) {
  const product = {
    id: "44444444-4444-4444-8444-444444444444",
    name: "Executive Desk",
    schemaVersion: 1,
    basePriceMinor: overrides.basePriceMinor ?? 12_000_000,
    currency: "PKR",
    optionGroups: [
      {
        key: "finish",
        label: "Wood finish",
        required: true,
        options: [
          { key: "sheesham", label: "Sheesham", priceAdjustmentMinor: 0 },
          { key: "walnut", label: "Walnut", priceAdjustmentMinor: 1_800_000 },
        ],
      },
      {
        key: "hardware",
        label: "Hardware",
        required: true,
        options: [
          { key: "brass", label: "Brass", priceAdjustmentMinor: 0 },
          { key: "steel", label: "Brushed steel", priceAdjustmentMinor: 400_000 },
        ],
      },
      {
        key: "storage",
        label: "Storage",
        required: true,
        options: [
          { key: "three_drawers", label: "Three drawers", priceAdjustmentMinor: 0 },
          { key: "seven_drawers", label: "Seven drawers", priceAdjustmentMinor: 2_400_000 },
        ],
      },
    ],
    rules: [],
    priceRules: overrides.priceRuleVersion
      ? [{ version: overrides.priceRuleVersion }]
      : [{ version: 1 }],
  };
  return product as unknown as ConfigurableProduct;
}

function config(selections: Record<string, string>): Configuration {
  return { selections };
}

describe("pricing calculation and currency handling (SRS 14.1)", () => {
  it("sums basePriceMinor and nonzero adjustments in catalogue order (integer paisa)", () => {
    const estimate = calculateEstimate(
      fixtureProduct(),
      config({ finish: "walnut", hardware: "brass", storage: "seven_drawers" }),
      PRICED_AT,
    );

    assert.equal(estimate.currency, "PKR");
    assert.equal(estimate.basePriceMinor, 12_000_000);
    assert.deepEqual(estimate.adjustments, [
      { label: "Wood finish: Walnut", amountMinor: 1_800_000 },
      { label: "Storage: Seven drawers", amountMinor: 2_400_000 },
    ]);
    assert.equal(estimate.totalMinor, 16_200_000);
    assert.equal(Number.isInteger(estimate.totalMinor), true);
    assert.equal(estimate.pricedAt, PRICED_AT);
    assert.equal(estimate.priceRuleVersion, 1);
  });

  it("omits zero adjustments and returns the base price when nothing adds cost", () => {
    const estimate = calculateEstimate(
      fixtureProduct(),
      config({ finish: "sheesham", hardware: "brass", storage: "three_drawers" }),
      PRICED_AT,
    );

    assert.deepEqual(estimate.adjustments, []);
    assert.equal(estimate.totalMinor, 12_000_000);
  });

  it("is deterministic for the same configuration and uses the active rule version", () => {
    const first = calculateEstimate(
      fixtureProduct({ priceRuleVersion: 4 }),
      config({ finish: "walnut", hardware: "steel", storage: "seven_drawers" }),
      "2026-12-18T10:00:00.000Z",
    );
    const second = calculateEstimate(
      fixtureProduct({ priceRuleVersion: 4 }),
      config({ finish: "walnut", hardware: "steel", storage: "seven_drawers" }),
      "2026-12-19T11:30:00.000Z",
    );

    assert.equal(first.totalMinor, 16_600_000);
    assert.equal(first.priceRuleVersion, 4);
    assert.deepEqual({ ...first, pricedAt: "ignored" }, { ...second, pricedAt: "ignored" });
  });

  it("handles a negative (discount) adjustment without floats and refuses a negative total", () => {
    const discounted = fixtureProduct();
    const product = {
      ...discounted,
      optionGroups: [
        {
          key: "finish",
          label: "Wood finish",
          required: true,
          options: [{ key: "clearance", label: "Clearance", priceAdjustmentMinor: -1_500_000 }],
        },
      ],
    } as unknown as ConfigurableProduct;

    const estimate = calculateEstimate(product, config({ finish: "clearance" }), PRICED_AT);
    assert.equal(estimate.totalMinor, 10_500_000);
    assert.deepEqual(estimate.adjustments, [
      { label: "Wood finish: Clearance", amountMinor: -1_500_000 },
    ]);

    const corrupt = {
      ...discounted,
      basePriceMinor: 500_000,
      optionGroups: [
        {
          key: "finish",
          label: "Wood finish",
          required: true,
          options: [{ key: "clearance", label: "Clearance", priceAdjustmentMinor: -1_500_000 }],
        },
      ],
    } as unknown as ConfigurableProduct;

    assert.throws(
      () => calculateEstimate(corrupt, config({ finish: "clearance" }), PRICED_AT),
      (error: unknown) =>
        error instanceof HttpError && error.status === 500 && error.code === "INTERNAL_ERROR",
    );
  });

  it("refuses to price when the product has no active price rule", () => {
    const product = {
      ...fixtureProduct(),
      priceRules: [],
    } as unknown as ConfigurableProduct;

    assert.throws(
      () => calculateEstimate(product, config({ finish: "sheesham" }), PRICED_AT),
      (error: unknown) =>
        error instanceof HttpError && error.status === 409 && error.code === "CONFLICT",
    );
  });

  it("rejects a non-PKR product instead of emitting a foreign currency", () => {
    const product = {
      ...fixtureProduct(),
      currency: "BDT",
    } as unknown as ConfigurableProduct;

    assert.throws(
      () => calculateEstimate(product, config({ finish: "sheesham" }), PRICED_AT),
      (error: unknown) => error instanceof Error && error.name === "ZodError",
    );
  });
});
