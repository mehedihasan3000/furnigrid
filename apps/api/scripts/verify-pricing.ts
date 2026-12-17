/**
 * Pricing estimate verification for Day 9.
 *
 * Run: pnpm pricing:verify
 * Through the Next.js proxy: pnpm pricing:verify --base-url http://localhost:3000
 *
 * Boots the real Express app on an ephemeral port unless `--base-url` is
 * supplied. It checks the deterministic breakdown for every seeded
 * combination, the failure paths (invalid configuration, malformed body,
 * unknown/draft product, schema mismatch, missing price rule), and temporary
 * catalogue rows (a negative adjustment and a v2 price rule) that are removed
 * again in `finally`, so the seeded catalogue is unchanged.
 */

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { Estimate, Violation } from "@furnigrid/contracts";
import { disconnectPrisma, getPrisma } from "@furnigrid/database";

import { createApp } from "../src/app.js";

type Row = Record<string, unknown>;

const failures: string[] = [];
let passes = 0;

function pass(label: string) {
  passes += 1;
  console.log(`  ok   ${label}`);
}

function fail(label: string, detail: string) {
  failures.push(`${label} - ${detail}`);
  console.log(`  FAIL ${label} - ${detail}`);
}

function check(label: string, condition: boolean, detail = "condition is false") {
  if (condition) pass(label);
  else fail(label, detail);
}

function equals<T>(label: string, actual: T, expected: T) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) pass(label);
  else fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function section(title: string) {
  console.log(`\n${title}`);
}

type Reply = {
  status: number;
  body: Row | null;
  rawBody: string;
  headers: Headers;
};

async function post(baseUrl: string, path: string, payload: unknown): Promise<Reply> {
  const response = await fetch(new URL(path, baseUrl), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "user-agent": "FurniGrid-PricingVerify/1.0",
    },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
  const rawBody = await response.text();
  let body: Row | null = null;
  try {
    body = rawBody ? (JSON.parse(rawBody) as Row) : null;
  } catch {
    body = null;
  }
  return { status: response.status, body, rawBody, headers: response.headers };
}

function violationsOf(reply: Reply): Violation[] {
  return (reply.body?.violations as Violation[] | undefined) ?? [];
}

function errorCode(reply: Reply): unknown {
  return (reply.body?.error as Row | undefined)?.code;
}

/** The money part of an estimate, for determinism comparisons. */
function moneyOf(reply: Reply) {
  const body = reply.body ?? {};
  return {
    currency: body.currency,
    basePriceMinor: body.basePriceMinor,
    adjustments: body.adjustments,
    totalMinor: body.totalMinor,
    priceRuleVersion: body.priceRuleVersion,
  };
}

async function main() {
  const baseUrlArgIndex = process.argv.indexOf("--base-url");
  const externalBaseUrl = baseUrlArgIndex >= 0 ? process.argv[baseUrlArgIndex + 1] : undefined;

  let server: ReturnType<typeof createServer> | undefined;
  let baseUrl: string;

  if (externalBaseUrl) {
    baseUrl = externalBaseUrl;
    console.log(`Verifying against ${baseUrl}`);
  } else {
    const localServer = createServer(createApp());
    await new Promise<void>((resolve) => localServer.listen(0, "127.0.0.1", resolve));
    server = localServer;
    const { port } = localServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
    console.log(`Verifying against the in-process API on ${baseUrl}`);
  }

  const prisma = getPrisma();
  const workspace = await prisma.workspace.findUnique({
    where: { slug: "furnigrid" },
    select: { id: true },
  });
  if (!workspace) {
    console.error("verify-pricing: the demo workspace is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const product = await prisma.product.findUnique({
    where: { workspaceId_slug: { workspaceId: workspace.id, slug: "executive-desk" } },
    select: {
      id: true,
      basePriceMinor: true,
      currency: true,
      schemaVersion: true,
      optionGroups: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          key: true,
          label: true,
          options: {
            where: { active: true },
            orderBy: { sortOrder: "asc" },
            select: { key: true, label: true, priceAdjustmentMinor: true },
          },
        },
      },
      priceRules: {
        where: { active: true, ruleType: "base_plus_options" },
        orderBy: { version: "desc" },
        select: { id: true, version: true },
      },
    },
  });
  if (!product) {
    console.error("verify-pricing: the Executive Desk is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }
  if (!product.priceRules[0]) {
    console.error("verify-pricing: the Executive Desk has no active price rule. Run pnpm db:seed.");
    process.exit(1);
  }

  const groups = product.optionGroups.filter((group) => group.options.length > 0);
  const basePriceMinor = product.basePriceMinor;
  const defaults = Object.fromEntries(
    groups.map((group) => [group.key, group.options[0]?.key ?? ""]),
  );
  const validBody = (selections: Record<string, string>) => ({
    productId: product.id,
    schemaVersion: product.schemaVersion,
    configuration: { selections },
  });

  /** Expected breakdown, computed independently from the database rows. */
  function expectedFor(selections: Record<string, string>) {
    const adjustments: { label: string; amountMinor: number }[] = [];
    for (const group of groups) {
      const option = group.options.find((candidate) => candidate.key === selections[group.key]);
      if (!option || option.priceAdjustmentMinor === 0) continue;
      adjustments.push({
        label: `${group.label}: ${option.label}`,
        amountMinor: option.priceAdjustmentMinor,
      });
    }
    const totalMinor =
      basePriceMinor + adjustments.reduce((sum, item) => sum + item.amountMinor, 0);
    return { adjustments, totalMinor };
  }

  const suffix = randomUUID().slice(0, 8);
  const draftSlug = `verify-pricing-draft-${suffix}`;
  const temporaryOptionKey = `verify_negative_${suffix}`;
  const createdRuleIds: string[] = [];
  const createdPriceRuleIds: string[] = [];
  let temporaryOptionId: string | null = null;
  let ruleVersionBumped = false;

  try {
    section("Reachability");
    const health = await fetch(new URL("/api/v1/health", baseUrl));
    equals("health is 200", health.status, 200);

    section("The default configuration is priced from the catalogue");
    const defaultsReply = await post(baseUrl, "/api/v1/pricing/estimate", validBody(defaults));
    equals("default status", defaultsReply.status, 200);
    equals("currency is PKR", defaultsReply.body?.currency, "PKR");
    equals(
      "base price is the product base",
      defaultsReply.body?.basePriceMinor,
      product.basePriceMinor,
    );
    equals(
      "default adjustments",
      defaultsReply.body?.adjustments,
      expectedFor(defaults).adjustments,
    );
    equals("default total", defaultsReply.body?.totalMinor, expectedFor(defaults).totalMinor);
    equals(
      "price rule version",
      defaultsReply.body?.priceRuleVersion,
      product.priceRules[0].version,
    );
    const pricedAt = String(defaultsReply.body?.pricedAt ?? "");
    check(
      "pricedAt is a fresh ISO timestamp",
      !Number.isNaN(Date.parse(pricedAt)) && Math.abs(Date.now() - Date.parse(pricedAt)) < 60_000,
      pricedAt,
    );
    check(
      "no internal fields leak",
      !("id" in (defaultsReply.body ?? {})) &&
        !("status" in (defaultsReply.body ?? {})) &&
        !defaultsReply.rawBody.includes("workspace"),
      defaultsReply.rawBody,
    );
    check(
      "rate limit headers are present",
      (defaultsReply.headers.get("ratelimit-limit") ?? "").length > 0,
      String(defaultsReply.headers.get("ratelimit-limit")),
    );
    equals("estimate is not cached", defaultsReply.headers.get("cache-control"), "no-store");

    section("The canonical example adds up to PKR 162,000");
    const canonical = await post(
      baseUrl,
      "/api/v1/pricing/estimate",
      validBody({ finish: "walnut", hardware: "brass", storage: "seven_drawers" }),
    );
    equals("canonical status", canonical.status, 200);
    equals("canonical total", canonical.body?.totalMinor, 16_200_000);
    equals("canonical adjustments", canonical.body?.adjustments, [
      { label: "Wood finish: Walnut", amountMinor: 1_800_000 },
      { label: "Storage: Seven drawers", amountMinor: 2_400_000 },
    ]);
    check(
      "canonical total equals base plus adjustments",
      Number(canonical.body?.basePriceMinor) +
        ((canonical.body?.adjustments as { amountMinor: number }[]) ?? []).reduce(
          (sum, item) => sum + item.amountMinor,
          0,
        ) ===
        canonical.body?.totalMinor,
    );

    const seededSnapshots = await prisma.designSnapshot.findMany({
      where: { design: { name: "Study desk", workspaceId: workspace.id } },
      select: { configurationJson: true, priceSnapshotJson: true },
    });
    const canonicalSelections: Record<string, string> = {
      finish: "walnut",
      hardware: "brass",
      storage: "seven_drawers",
    };
    const walnutSnapshot = seededSnapshots.find((snapshot) => {
      const selections =
        (snapshot.configurationJson as { selections?: Record<string, string> }).selections ?? {};
      const expected = Object.entries(canonicalSelections);
      return (
        Object.keys(selections).length === expected.length &&
        expected.every(([key, value]) => selections[key] === value)
      );
    });
    const snapshotPrice = (
      walnutSnapshot?.priceSnapshotJson as { price?: { totalMinor?: number } } | undefined
    )?.price?.totalMinor;
    equals(
      "canonical total equals the seeded snapshot total",
      canonical.body?.totalMinor,
      snapshotPrice,
    );

    section("Every seeded combination matches the independent sum");
    let combinations = 0;
    let combinationFailures = 0;
    const keys = groups.map((group) => group.key);
    const walk = async (index: number, selections: Record<string, string>) => {
      if (index === keys.length) {
        combinations += 1;
        const reply = await post(baseUrl, "/api/v1/pricing/estimate", validBody(selections));
        const expected = expectedFor(selections);
        const ok =
          reply.status === 200 &&
          JSON.stringify(reply.body?.adjustments) === JSON.stringify(expected.adjustments) &&
          reply.body?.totalMinor === expected.totalMinor;
        if (!ok) {
          combinationFailures += 1;
          fail(
            `combination ${Object.values(selections).join("/")}`,
            `expected ${JSON.stringify(expected)}, got ${JSON.stringify(moneyOf(reply))}`,
          );
        }
        return;
      }
      const group = groups[index];
      for (const option of group.options) {
        await walk(index + 1, { ...selections, [group.key]: option.key });
      }
    };
    await walk(0, {});
    equals(
      "every combination was priced",
      combinations,
      groups.reduce((n, g) => n * g.options.length, 1),
    );
    equals("no combination mismatched", combinationFailures, 0);

    section("Pricing is deterministic and ignores client-supplied money");
    const repeat = await post(
      baseUrl,
      "/api/v1/pricing/estimate",
      validBody({ finish: "walnut", hardware: "brass", storage: "seven_drawers" }),
    );
    equals("repeat request prices identically", moneyOf(repeat), moneyOf(canonical));

    const tampered = await post(baseUrl, "/api/v1/pricing/estimate", {
      ...validBody({ finish: "walnut", hardware: "brass", storage: "seven_drawers" }),
      totalMinor: 1,
      basePriceMinor: 1,
      discountMinor: 99_999_999,
      currency: "PKR",
      priceRuleVersion: 99,
    });
    equals("client-supplied money is ignored", moneyOf(tampered), moneyOf(canonical));

    section("Invalid configurations are never priced");
    const { hardware: _hardware, ...withoutHardware } = defaults;
    const missing = await post(baseUrl, "/api/v1/pricing/estimate", validBody(withoutHardware));
    equals("missing group status", missing.status, 400);
    equals("missing group flag", missing.body?.valid, false);
    check(
      "missing group code",
      violationsOf(missing).some(
        (violation) =>
          violation.code === "REQUIRED_GROUP_MISSING" && violation.group === "hardware",
      ),
      JSON.stringify(violationsOf(missing)),
    );
    check(
      "no price leaks into a rejected estimate",
      !missing.rawBody.includes("totalMinor") && !missing.rawBody.includes("basePriceMinor"),
      missing.rawBody,
    );

    const mismatch = await post(baseUrl, "/api/v1/pricing/estimate", {
      ...validBody(defaults),
      schemaVersion: product.schemaVersion + 1,
    });
    equals("schema mismatch status", mismatch.status, 400);
    check(
      "schema mismatch code",
      violationsOf(mismatch).some((violation) => violation.code === "SCHEMA_VERSION_MISMATCH"),
      JSON.stringify(violationsOf(mismatch)),
    );

    const denyRule = await prisma.compatibilityRule.create({
      data: {
        productId: product.id,
        ruleDefinition: {
          all: [
            {
              if: { group: "finish", option: "black" },
              then: { group: "hardware", deny: ["brass"] },
            },
          ],
        },
      },
    });
    createdRuleIds.push(denyRule.id);

    const denied = await post(
      baseUrl,
      "/api/v1/pricing/estimate",
      validBody({ ...defaults, finish: "black", hardware: "brass" }),
    );
    equals("incompatible combination status", denied.status, 400);
    check(
      "incompatible combination code",
      violationsOf(denied).some((violation) => violation.code === "INCOMPATIBLE_COMBINATION"),
      JSON.stringify(violationsOf(denied)),
    );

    const allowed = await post(
      baseUrl,
      "/api/v1/pricing/estimate",
      validBody({ ...defaults, finish: "black", hardware: "steel" }),
    );
    equals("rule-compatible combination is priced", allowed.status, 200);

    section("Unreadable products behave like the catalogue");
    const unknownProduct = await post(baseUrl, "/api/v1/pricing/estimate", {
      ...validBody(defaults),
      productId: randomUUID(),
    });
    equals("unknown product status", unknownProduct.status, 404);
    equals("unknown product code", errorCode(unknownProduct), "NOT_FOUND");

    const draft = await prisma.product.create({
      data: {
        workspaceId: workspace.id,
        slug: draftSlug,
        name: "Verification Pricing Draft",
        description: "Must not be priceable.",
        category: "desks",
        basePriceMinor: 1_000_000,
        status: "DRAFT",
      },
    });
    const draftReply = await post(baseUrl, "/api/v1/pricing/estimate", {
      ...validBody(defaults),
      productId: draft.id,
    });
    equals("draft product status", draftReply.status, 404);

    section("Malformed requests use the error envelope");
    const badUuid = await post(baseUrl, "/api/v1/pricing/estimate", {
      ...validBody(defaults),
      productId: "not-a-uuid",
    });
    equals("bad product id status", badUuid.status, 400);
    equals("bad product id code", errorCode(badUuid), "VALIDATION_ERROR");

    const badJson = await post(baseUrl, "/api/v1/pricing/estimate", "{ nope");
    equals("malformed JSON status", badJson.status, 400);
    equals("malformed JSON code", errorCode(badJson), "VALIDATION_ERROR");

    section("Negative adjustments are signed, not clamped");
    const finishGroup = groups.find((group) => group.key === "finish");
    if (finishGroup) {
      const temporaryOption = await prisma.option.create({
        data: {
          groupId: finishGroup.id,
          key: temporaryOptionKey,
          label: "Verification discount",
          priceAdjustmentMinor: -500_000,
          sortOrder: 999,
        },
      });
      temporaryOptionId = temporaryOption.id;

      const discounted = await post(
        baseUrl,
        "/api/v1/pricing/estimate",
        validBody({ ...defaults, finish: temporaryOptionKey }),
      );
      equals("discounted status", discounted.status, 200);
      equals("discounted total", discounted.body?.totalMinor, product.basePriceMinor - 500_000);
      check(
        "discount line is present",
        JSON.stringify(discounted.body?.adjustments) ===
          JSON.stringify([{ label: "Wood finish: Verification discount", amountMinor: -500_000 }]),
        JSON.stringify(discounted.body?.adjustments),
      );
    }

    section("The active price rule version is reported");
    const versionRule = await prisma.priceRule.create({
      data: {
        productId: product.id,
        ruleType: "base_plus_options",
        version: product.priceRules[0].version + 1,
        ruleDefinition: {
          basePriceMinor: product.basePriceMinor,
          currency: "PKR",
          adjustmentSource: "Option.priceAdjustmentMinor",
        },
      },
    });
    createdPriceRuleIds.push(versionRule.id);
    ruleVersionBumped = true;

    const versioned = await post(baseUrl, "/api/v1/pricing/estimate", validBody(defaults));
    equals("newest active rule wins", versioned.body?.priceRuleVersion, versionRule.version);
    equals(
      "amounts are unchanged by the rule version",
      versioned.body?.totalMinor,
      expectedFor(defaults).totalMinor,
    );

    await prisma.priceRule.delete({ where: { id: versionRule.id } });
    createdPriceRuleIds.length = 0;
    ruleVersionBumped = false;

    const restored = await post(baseUrl, "/api/v1/pricing/estimate", validBody(defaults));
    equals(
      "version returns after cleanup",
      restored.body?.priceRuleVersion,
      product.priceRules[0].version,
    );

    section("A product without an active price rule cannot be priced");
    await prisma.priceRule.updateMany({
      where: { productId: product.id },
      data: { active: false },
    });
    const unruly = await post(baseUrl, "/api/v1/pricing/estimate", validBody(defaults)).finally(
      async () => {
        await prisma.priceRule.updateMany({
          where: { productId: product.id },
          data: { active: true },
        });
      },
    );
    equals("missing rule status", unruly.status, 409);
    equals("missing rule code", errorCode(unruly), "CONFLICT");
  } finally {
    if (ruleVersionBumped) {
      await prisma.priceRule
        .deleteMany({ where: { id: { in: createdPriceRuleIds } } })
        .catch(() => undefined);
    }
    if (createdRuleIds.length > 0) {
      await prisma.compatibilityRule
        .deleteMany({ where: { id: { in: createdRuleIds } } })
        .catch(() => undefined);
    }
    if (temporaryOptionId) {
      await prisma.option.delete({ where: { id: temporaryOptionId } }).catch(() => undefined);
    }
    await prisma.product
      .deleteMany({ where: { workspaceId: workspace.id, slug: draftSlug } })
      .catch(() => undefined);

    if (server) {
      await new Promise<void>((resolve, reject) =>
        server?.close((error) => (error ? reject(error) : resolve())),
      );
    }
    await disconnectPrisma();
  }
}

try {
  await main();
} catch (error) {
  console.error("verify-pricing crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
