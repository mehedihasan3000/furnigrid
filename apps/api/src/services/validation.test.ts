import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Configuration } from "@furnigrid/contracts";

import { evaluateConfiguration, type ConfigurableProduct } from "./validation.js";

const PRODUCT_ID = "44444444-4444-4444-8444-444444444444";

function fixtureProduct(overrides: { storageRequired?: boolean; rules?: unknown[] } = {}) {
  const product = {
    id: PRODUCT_ID,
    name: "Executive Desk",
    schemaVersion: 1,
    basePriceMinor: 12_000_000,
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
        required: overrides.storageRequired ?? true,
        options: [
          { key: "three_drawers", label: "Three drawers", priceAdjustmentMinor: 0 },
          { key: "seven_drawers", label: "Seven drawers", priceAdjustmentMinor: 2_400_000 },
        ],
      },
    ],
    rules: overrides.rules ?? [
      {
        id: "rule-deny",
        version: 1,
        ruleDefinition: {
          all: [
            {
              if: { group: "finish", option: "walnut" },
              then: { group: "hardware", deny: ["steel"] },
            },
          ],
        },
      },
      {
        id: "rule-requires",
        version: 1,
        ruleDefinition: {
          all: [
            {
              if: { group: "storage", option: "seven_drawers" },
              then: { requires: [{ group: "finish", allow: ["walnut"] }] },
            },
          ],
        },
      },
      {
        id: "rule-dimensions",
        version: 1,
        ruleDefinition: {
          all: [],
          dimensions: {
            widthMm: { min: 1200, max: 2000, step: 50 },
            depthMm: { min: 600, max: 1000 },
            heightMm: { min: 700, max: 800, step: 10 },
          },
        },
      },
    ],
    priceRules: [{ version: 1 }],
  };
  return product as unknown as ConfigurableProduct;
}

function input(
  selections: Record<string, string>,
  extra: { schemaVersion?: number; dimensions?: Configuration["dimensions"] } = {},
) {
  return {
    productId: PRODUCT_ID,
    schemaVersion: extra.schemaVersion ?? 1,
    configuration: {
      selections,
      ...(extra.dimensions ? { dimensions: extra.dimensions } : {}),
    },
  };
}

const VALID = { finish: "walnut", hardware: "brass", storage: "seven_drawers" };

describe("configuration validation (SRS 14.1)", () => {
  it("accepts a valid configuration and normalizes selections into catalogue order", () => {
    const outcome = evaluateConfiguration(
      fixtureProduct(),
      input({
        storage: "seven_drawers",
        finish: "walnut",
        hardware: "brass",
      }),
    );

    assert.equal(outcome.valid, true);
    assert.deepEqual(outcome.violations, []);
    assert.deepEqual(Object.keys(outcome.normalized!.selections), [
      "finish",
      "hardware",
      "storage",
    ]);
    assert.deepEqual(outcome.normalized!.selections, VALID);
    assert.equal("dimensions" in outcome.normalized!, false);
  });

  it("keeps optional dimensions on the normalized configuration", () => {
    const dimensions = { widthMm: 1800, depthMm: 900, heightMm: 760 };
    const outcome = evaluateConfiguration(fixtureProduct(), input(VALID, { dimensions }));

    assert.equal(outcome.valid, true);
    assert.deepEqual(outcome.normalized!.dimensions, dimensions);
  });

  it("rejects a schema version mismatch without normalizing", () => {
    const outcome = evaluateConfiguration(fixtureProduct(), input(VALID, { schemaVersion: 2 }));

    assert.equal(outcome.valid, false);
    assert.equal(outcome.normalized, undefined);
    assert.deepEqual(
      outcome.violations.map((violation) => violation.code),
      ["SCHEMA_VERSION_MISMATCH"],
    );
  });

  it("reports unknown groups and unavailable options", () => {
    const outcome = evaluateConfiguration(
      fixtureProduct(),
      input({
        finish: "walnut",
        hardware: "brass",
        storage: "seven_drawers",
        cup_holders: "two",
        color: "red",
      }),
    );

    assert.equal(outcome.valid, false);
    assert.deepEqual(
      outcome.violations.map((violation) => [violation.code, violation.group]),
      [
        ["UNKNOWN_GROUP", "cup_holders"],
        ["UNKNOWN_GROUP", "color"],
      ],
    );

    const unavailable = evaluateConfiguration(
      fixtureProduct(),
      input({ finish: "teak", hardware: "brass", storage: "three_drawers" }),
    );
    assert.equal(unavailable.valid, false);
    assert.deepEqual(
      unavailable.violations.map((violation) => [
        violation.code,
        violation.group,
        violation.option,
      ]),
      [["OPTION_NOT_AVAILABLE", "finish", "teak"]],
    );
  });

  it("requires every required group and allows missing optional groups", () => {
    const missing = evaluateConfiguration(fixtureProduct(), input({}));
    assert.equal(missing.valid, false);
    assert.deepEqual(
      missing.violations.map((violation) => [violation.code, violation.group]),
      [
        ["REQUIRED_GROUP_MISSING", "finish"],
        ["REQUIRED_GROUP_MISSING", "hardware"],
        ["REQUIRED_GROUP_MISSING", "storage"],
      ],
    );

    const optional = evaluateConfiguration(
      fixtureProduct({ rules: [], storageRequired: false }),
      input({ finish: "sheesham", hardware: "brass" }),
    );
    assert.equal(optional.valid, true);
    assert.deepEqual(optional.normalized!.selections, { finish: "sheesham", hardware: "brass" });
  });

  it("enforces deny compatibility rules", () => {
    const outcome = evaluateConfiguration(fixtureProduct(), input({ ...VALID, hardware: "steel" }));

    assert.equal(outcome.valid, false);
    assert.deepEqual(
      outcome.violations.map((violation) => [violation.code, violation.group, violation.option]),
      [["INCOMPATIBLE_COMBINATION", "hardware", "steel"]],
    );
    assert.match(outcome.violations[0]!.message!, /Walnut cannot be combined with Brushed steel/);
  });

  it("enforces requires compatibility rules in both directions", () => {
    const blocked = evaluateConfiguration(
      fixtureProduct(),
      input({ finish: "sheesham", hardware: "brass", storage: "seven_drawers" }),
    );
    assert.equal(blocked.valid, false);
    assert.deepEqual(
      blocked.violations.map((violation) => [violation.code, violation.group, violation.option]),
      [["INCOMPATIBLE_COMBINATION", "finish", "sheesham"]],
    );

    const allowed = evaluateConfiguration(fixtureProduct(), input(VALID));
    assert.equal(allowed.valid, true);
  });

  it("ignores malformed compatibility rule rows instead of blocking the customer", () => {
    const outcome = evaluateConfiguration(
      fixtureProduct({ rules: [{ id: "bad-rule", version: 3, ruleDefinition: { all: "nope" } }] }),
      input(VALID),
    );

    assert.equal(outcome.valid, true);
    assert.deepEqual(outcome.normalized!.selections, VALID);
  });

  it("enforces dimension boundaries, steps, and omitted fields", () => {
    const atMin = evaluateConfiguration(
      fixtureProduct(),
      input(VALID, { dimensions: { widthMm: 1200, depthMm: 600, heightMm: 700 } }),
    );
    assert.equal(atMin.valid, true);

    const atMax = evaluateConfiguration(
      fixtureProduct(),
      input(VALID, { dimensions: { widthMm: 2000, depthMm: 1000, heightMm: 800 } }),
    );
    assert.equal(atMax.valid, true);

    const outside = evaluateConfiguration(
      fixtureProduct(),
      input(VALID, { dimensions: { widthMm: 1199, depthMm: 1001, heightMm: 801 } }),
    );
    assert.equal(outside.valid, false);
    assert.deepEqual(
      outside.violations.map((violation) => [violation.code, violation.option]),
      [
        ["DIMENSION_OUT_OF_RANGE", "widthMm"],
        ["DIMENSION_OUT_OF_RANGE", "depthMm"],
        ["DIMENSION_OUT_OF_RANGE", "heightMm"],
      ],
    );

    const offStep = evaluateConfiguration(
      fixtureProduct(),
      input(VALID, { dimensions: { widthMm: 1240, heightMm: 705 } }),
    );
    assert.equal(offStep.valid, false);
    assert.deepEqual(
      offStep.violations.map((violation) => [violation.code, violation.option]),
      [
        ["DIMENSION_OUT_OF_RANGE", "widthMm"],
        ["DIMENSION_OUT_OF_RANGE", "heightMm"],
      ],
    );

    const partial = evaluateConfiguration(
      fixtureProduct(),
      input(VALID, { dimensions: { widthMm: 1500 } }),
    );
    assert.equal(partial.valid, true);
    assert.deepEqual(partial.normalized!.dimensions, { widthMm: 1500 });
  });
});
