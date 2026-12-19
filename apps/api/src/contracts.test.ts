import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  QUOTE_TRANSITIONS,
  configurationRefSchema,
  configurationSchema,
  contactSchema,
  createQuoteRequestSchema,
  currencySchema,
  dimensionsSchema,
  estimateSchema,
  formatPkr,
  minorUnitsSchema,
  moneySchema,
  optionSelectionsSchema,
  quoteStatusSchema,
  signInInputSchema,
  signUpInputSchema,
  updateQuoteStatusRequestSchema,
  type QuoteStatus,
} from "@furnigrid/contracts";

const PRODUCT_ID = "44444444-4444-4444-8444-444444444444";
const SNAPSHOT_ID = "99999999-9999-4999-8999-999999999999";

function normalize(value: string) {
  return value.replace(/\u00a0/g, " ");
}

describe("configuration schema validation (SRS 14.1)", () => {
  it("accepts structured selections and optional dimensions", () => {
    const parsed = configurationSchema.parse({
      selections: { finish: "walnut", hardware: "brass", storage: "seven_drawers" },
      dimensions: { widthMm: 1800, depthMm: 900, heightMm: 760 },
      unexpected: "stripped",
    });

    assert.deepEqual(parsed, {
      selections: { finish: "walnut", hardware: "brass", storage: "seven_drawers" },
      dimensions: { widthMm: 1800, depthMm: 900, heightMm: 760 },
    });
    assert.equal(configurationSchema.safeParse({ selections: {} }).success, true);
  });

  it("rejects empty group/option keys and non-string selections", () => {
    assert.equal(optionSelectionsSchema.safeParse({ "": "walnut" }).success, false);
    assert.equal(optionSelectionsSchema.safeParse({ finish: "" }).success, false);
    assert.equal(optionSelectionsSchema.safeParse({ finish: 1 }).success, false);
    assert.equal(configurationSchema.safeParse({ selections: ["walnut"] }).success, false);
    assert.equal(configurationSchema.safeParse({}).success, false);
  });

  it("accepts partial positive integer dimensions and rejects invalid boundaries", () => {
    assert.equal(dimensionsSchema.safeParse({}).success, true);
    assert.equal(dimensionsSchema.safeParse({ widthMm: 1 }).success, true);
    assert.equal(dimensionsSchema.safeParse({ widthMm: 0 }).success, false);
    assert.equal(dimensionsSchema.safeParse({ widthMm: -1200 }).success, false);
    assert.equal(dimensionsSchema.safeParse({ widthMm: 1200.5 }).success, false);
    assert.equal(dimensionsSchema.safeParse({ depthMm: "900" }).success, false);
  });

  it("requires a UUID productId and positive integer schemaVersion on configuration requests", () => {
    const valid = { productId: PRODUCT_ID, schemaVersion: 1, configuration: { selections: {} } };
    assert.equal(configurationRefSchema.safeParse(valid).success, true);
    assert.equal(
      configurationRefSchema.safeParse({ ...valid, productId: "desk-1" }).success,
      false,
    );
    assert.equal(configurationRefSchema.safeParse({ ...valid, schemaVersion: 0 }).success, false);
    assert.equal(configurationRefSchema.safeParse({ ...valid, schemaVersion: 1.5 }).success, false);
    assert.equal(configurationRefSchema.safeParse({ ...valid, configuration: {} }).success, false);
  });
});

describe("currency handling and PKR formatting (SRS 14.1)", () => {
  it("formats integer paisa as whole PKR using en-PK", () => {
    assert.equal(normalize(formatPkr(16_200_000)), "PKR 162,000");
    assert.equal(normalize(formatPkr(12_000_000)), "PKR 120,000");
    assert.equal(normalize(formatPkr(123_456_700)), "PKR 1,234,567");
    assert.equal(normalize(formatPkr(0)), "PKR 0");
  });

  it("accepts only nonnegative, non-fractional PKR minor units", () => {
    assert.equal(moneySchema.safeParse({ currency: "PKR", amountMinor: 0 }).success, true);
    assert.equal(moneySchema.safeParse({ currency: "PKR", amountMinor: 16_200_000 }).success, true);
    assert.equal(moneySchema.safeParse({ currency: "PKR", amountMinor: 100.5 }).success, false);
    assert.equal(moneySchema.safeParse({ currency: "PKR", amountMinor: -1 }).success, false);
    assert.equal(moneySchema.safeParse({ currency: "USD", amountMinor: 100 }).success, false);
    assert.equal(moneySchema.safeParse({ currency: "BDT", amountMinor: 100 }).success, false);
    assert.equal(currencySchema.safeParse("PKR").success, true);
    assert.equal(currencySchema.safeParse("INR").success, false);
    assert.equal(minorUnitsSchema.safeParse(100).success, true);
    assert.equal(minorUnitsSchema.safeParse(100.25).success, false);
  });

  it("rejects estimates in any currency other than PKR", () => {
    const estimate = {
      currency: "PKR",
      basePriceMinor: 12_000_000,
      adjustments: [{ label: "Wood finish: Walnut", amountMinor: 1_800_000 }],
      totalMinor: 13_800_000,
      pricedAt: "2026-12-18T10:00:00.000Z",
      priceRuleVersion: 1,
    };
    assert.equal(estimateSchema.safeParse(estimate).success, true);
    assert.equal(estimateSchema.safeParse({ ...estimate, currency: "BDT" }).success, false);
    assert.equal(estimateSchema.safeParse({ ...estimate, totalMinor: -1 }).success, false);
    assert.equal(estimateSchema.safeParse({ ...estimate, priceRuleVersion: 0 }).success, false);
  });
});

describe("quote status transition rules (SRS 14.1)", () => {
  it("defines exactly the permitted lifecycle edges", () => {
    assert.deepEqual(QUOTE_TRANSITIONS, {
      SUBMITTED: ["UNDER_REVIEW", "CLOSED"],
      UNDER_REVIEW: ["QUOTED", "DECLINED", "CLOSED"],
      QUOTED: ["ACCEPTED", "DECLINED", "CLOSED"],
      ACCEPTED: ["CLOSED"],
      DECLINED: ["CLOSED"],
      CLOSED: [],
    });

    for (const status of quoteStatusSchema.options) {
      const targets: readonly QuoteStatus[] = QUOTE_TRANSITIONS[status];
      assert.equal(targets.includes(status), false, `${status} cannot move to itself`);
      for (const target of targets) {
        assert.equal(quoteStatusSchema.safeParse(target).success, true);
      }
    }
  });

  it("blocks skipping, reversing, and terminal-state transitions", () => {
    const disallowed: [QuoteStatus, QuoteStatus][] = [
      ["SUBMITTED", "QUOTED"],
      ["SUBMITTED", "ACCEPTED"],
      ["SUBMITTED", "DECLINED"],
      ["UNDER_REVIEW", "ACCEPTED"],
      ["UNDER_REVIEW", "SUBMITTED"],
      ["QUOTED", "UNDER_REVIEW"],
      ["ACCEPTED", "DECLINED"],
      ["DECLINED", "ACCEPTED"],
    ];
    for (const [from, to] of disallowed) {
      assert.equal(QUOTE_TRANSITIONS[from].includes(to), false, `${from} -> ${to} must be blocked`);
    }
    for (const status of quoteStatusSchema.options) {
      assert.equal(QUOTE_TRANSITIONS[status].includes("CLOSED") || status === "CLOSED", true);
      assert.equal(QUOTE_TRANSITIONS.CLOSED.includes(status), false);
    }
  });

  it("validates status update requests and trims notes", () => {
    const parsed = updateQuoteStatusRequestSchema.parse({
      status: "UNDER_REVIEW",
      note: "  Checking walnut stock with the workshop.  ",
    });
    assert.deepEqual(parsed, {
      status: "UNDER_REVIEW",
      note: "Checking walnut stock with the workshop.",
    });
    assert.equal(
      updateQuoteStatusRequestSchema.safeParse({ status: "UNDER_REVIEW" }).success,
      true,
    );
    assert.equal(updateQuoteStatusRequestSchema.safeParse({ status: "SHIPPED" }).success, false);
    assert.equal(
      updateQuoteStatusRequestSchema.safeParse({ status: "QUOTED", note: "x".repeat(501) }).success,
      false,
    );
    assert.equal(
      updateQuoteStatusRequestSchema.safeParse({ status: "QUOTED", actorId: PRODUCT_ID }).success,
      true,
      "unknown fields are stripped by the schema",
    );
    assert.equal(
      Object.hasOwn(
        updateQuoteStatusRequestSchema.parse({ status: "QUOTED", actorId: PRODUCT_ID }),
        "actorId",
      ),
      false,
    );
  });

  it("normalizes contact details and rejects malformed quotes", () => {
    const contact = contactSchema.parse({
      fullName: "  Ayesha Khan  ",
      phone: " +92 300 1234567 ",
      city: " Lahore ",
      email: "ayesha@example.pk",
    });
    assert.deepEqual(contact, {
      fullName: "Ayesha Khan",
      phone: "+92 300 1234567",
      city: "Lahore",
      email: "ayesha@example.pk",
    });
    assert.equal(
      contactSchema.safeParse({ fullName: "Ayesha Khan", phone: "0300-1234567", city: "Karachi" })
        .success,
      true,
    );
    assert.equal(
      contactSchema.safeParse({ fullName: "A", phone: "+92 300 1234567", city: "Lahore" }).success,
      false,
    );
    assert.equal(
      contactSchema.safeParse({ fullName: "Ayesha Khan", phone: "call me", city: "Lahore" })
        .success,
      false,
    );
    assert.equal(
      contactSchema.safeParse({
        fullName: "Ayesha Khan",
        phone: "+92 300 1234567",
        city: "Lahore",
        email: "not-an-email",
      }).success,
      false,
    );

    const quote = createQuoteRequestSchema.parse({
      snapshotId: SNAPSHOT_ID,
      contact: { fullName: "Ayesha Khan", phone: "+92 300 1234567", city: "Lahore" },
      notes: "  Deliver after Eid.  ",
    });
    assert.equal(quote.notes, "Deliver after Eid.");
    assert.equal(
      createQuoteRequestSchema.safeParse({
        snapshotId: "not-a-uuid",
        contact: { fullName: "Ayesha Khan", phone: "+92 300 1234567", city: "Lahore" },
      }).success,
      false,
    );
  });
});

describe("registration and sign-in input schemas (FR-AUTH-01)", () => {
  it("accepts a valid registration and trims the name", () => {
    const parsed = signUpInputSchema.parse({
      name: "  Ayesha Khan  ",
      email: "ayesha@example.pk",
      password: "correct-horse-battery",
      role: "ADMIN",
      workspaceId: SNAPSHOT_ID,
    });
    assert.deepEqual(parsed, {
      name: "Ayesha Khan",
      email: "ayesha@example.pk",
      password: "correct-horse-battery",
    });
  });

  it("rejects empty names, invalid emails, and passwords outside 8-128 characters", () => {
    const base = { name: "Ayesha", email: "ayesha@example.pk", password: "12345678" };
    assert.equal(signUpInputSchema.safeParse({ ...base, name: "   " }).success, false);
    assert.equal(signUpInputSchema.safeParse({ ...base, name: "x".repeat(81) }).success, false);
    assert.equal(signUpInputSchema.safeParse({ ...base, email: "not-an-email" }).success, false);
    assert.equal(signUpInputSchema.safeParse({ ...base, password: "short" }).success, false);
    assert.equal(
      signUpInputSchema.safeParse({ ...base, password: "x".repeat(129) }).success,
      false,
    );
    assert.equal(signUpInputSchema.safeParse({ ...base, password: "x".repeat(128) }).success, true);
  });

  it("keeps the sign-in shape limited to email and password", () => {
    const parsed = signInInputSchema.parse({
      email: "demo@furnigrid.pk",
      password: "demo-password",
    });
    assert.deepEqual(parsed, { email: "demo@furnigrid.pk", password: "demo-password" });
    assert.equal(signInInputSchema.safeParse({ email: "demo@furnigrid.pk" }).success, false);
  });
});
