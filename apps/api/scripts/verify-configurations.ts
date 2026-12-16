/**
 * Configuration validation verification for Day 8.
 *
 * Run: pnpm configurations:verify
 * Through the Next.js proxy: pnpm configurations:verify --base-url http://localhost:3000
 *
 * Boots the real Express app on an ephemeral port unless `--base-url` is
 * supplied. It checks the structural contract, every seeded combination, and
 * the compatibility rule engine using temporary rules and an inactive option
 * that are removed again in `finally`, so the seeded catalogue is unchanged.
 */

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { disconnectPrisma, getPrisma } from "@furnigrid/database";
import type { Violation } from "@furnigrid/contracts";
import type { Request, RequestHandler, Response } from "express";

import { createApp } from "../src/app.js";
import { rateLimit } from "../src/middleware/rate-limit.js";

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
      "user-agent": "FurniGrid-ConfigurationVerify/1.0",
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
    console.error("verify-configurations: the demo workspace is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const product = await prisma.product.findUnique({
    where: { workspaceId_slug: { workspaceId: workspace.id, slug: "executive-desk" } },
    select: {
      id: true,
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
            select: { key: true, label: true },
          },
        },
      },
    },
  });
  if (!product) {
    console.error("verify-configurations: the Executive Desk is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const groups = product.optionGroups.filter((group) => group.options.length > 0);
  const defaults = Object.fromEntries(
    groups.map((group) => [group.key, group.options[0]?.key ?? ""]),
  );
  const validBody = (selections: Record<string, string>) => ({
    productId: product.id,
    schemaVersion: product.schemaVersion,
    configuration: { selections },
  });

  const suffix = randomUUID().slice(0, 8);
  const draftSlug = `verify-config-draft-${suffix}`;
  const inactiveOptionKey = `verify_inactive_${suffix}`;
  const createdRuleIds: string[] = [];
  const storageGroup = groups.find((group) => group.key === "storage");
  let inactiveOptionId: string | null = null;

  try {
    section("Reachability");
    const health = await fetch(new URL("/api/v1/health", baseUrl));
    equals("health is 200", health.status, 200);

    section("A complete, seeded configuration is valid");
    const valid = await post(baseUrl, "/api/v1/configurations/validate", validBody(defaults));
    equals("valid status", valid.status, 200);
    equals("valid flag", valid.body?.valid, true);
    equals("no violations", violationsOf(valid), []);
    const normalized = (
      valid.body?.normalized as { selections?: Record<string, string> } | undefined
    )?.selections;
    equals("normalized selections", normalized, defaults);
    equals("normalized follows catalogue order", Object.keys(normalized ?? {}), [
      ...groups.map((group) => group.key),
    ]);
    check("no price leaks into validation", !valid.rawBody.includes("totalMinor"));
    check(
      "rate limit headers are present",
      (valid.headers.get("ratelimit-limit") ?? "").length > 0,
      String(valid.headers.get("ratelimit-limit")),
    );

    section("Representative combinations stay valid");
    const combos = [
      defaults,
      { finish: "walnut", hardware: "steel", storage: "seven_drawers" },
      { finish: "black", hardware: "black", storage: "three_drawers" },
      { finish: "oak", hardware: "brass", storage: "seven_drawers" },
    ];
    for (const selections of combos) {
      const reply = await post(baseUrl, "/api/v1/configurations/validate", validBody(selections));
      equals(`combo ${Object.values(selections).join("/")}`, reply.status, 200);
    }

    section("Structural violations are explained");
    const { hardware: _hardware, ...withoutHardware } = defaults;
    const missing = await post(
      baseUrl,
      "/api/v1/configurations/validate",
      validBody(withoutHardware),
    );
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
      "missing group has a human message",
      (violationsOf(missing)[0]?.message ?? "").length > 0,
    );

    const unknownGroup = await post(
      baseUrl,
      "/api/v1/configurations/validate",
      validBody({ ...defaults, width: "w1800" }),
    );
    equals("unknown group status", unknownGroup.status, 400);
    check(
      "unknown group code",
      violationsOf(unknownGroup).some(
        (violation) => violation.code === "UNKNOWN_GROUP" && violation.group === "width",
      ),
      JSON.stringify(violationsOf(unknownGroup)),
    );

    const unknownOption = await post(
      baseUrl,
      "/api/v1/configurations/validate",
      validBody({ ...defaults, finish: "marble" }),
    );
    equals("unknown option status", unknownOption.status, 400);
    check(
      "unknown option code",
      violationsOf(unknownOption).some(
        (violation) =>
          violation.code === "OPTION_NOT_AVAILABLE" &&
          violation.group === "finish" &&
          violation.option === "marble",
      ),
      JSON.stringify(violationsOf(unknownOption)),
    );

    const mismatch = await post(baseUrl, "/api/v1/configurations/validate", {
      ...validBody(defaults),
      schemaVersion: product.schemaVersion + 1,
    });
    equals("schema mismatch status", mismatch.status, 400);
    check(
      "schema mismatch code",
      violationsOf(mismatch).some((violation) => violation.code === "SCHEMA_VERSION_MISMATCH"),
      JSON.stringify(violationsOf(mismatch)),
    );

    section("Inactive options are rejected");
    if (storageGroup) {
      const inactive = await prisma.option.create({
        data: {
          groupId: storageGroup.id,
          key: inactiveOptionKey,
          label: "Verification inactive",
          active: false,
        },
      });
      inactiveOptionId = inactive.id;

      const reply = await post(
        baseUrl,
        "/api/v1/configurations/validate",
        validBody({ ...defaults, storage: inactiveOptionKey }),
      );
      equals("inactive option status", reply.status, 400);
      check(
        "inactive option code",
        violationsOf(reply).some(
          (violation) =>
            violation.code === "OPTION_NOT_AVAILABLE" &&
            violation.group === "storage" &&
            violation.option === inactiveOptionKey,
        ),
        JSON.stringify(violationsOf(reply)),
      );
    }

    section("Unreadable products behave like the catalogue");
    const unknownProduct = await post(baseUrl, "/api/v1/configurations/validate", {
      ...validBody(defaults),
      productId: randomUUID(),
    });
    equals("unknown product status", unknownProduct.status, 404);
    equals("unknown product code", errorCode(unknownProduct), "NOT_FOUND");

    const draft = await prisma.product.create({
      data: {
        workspaceId: workspace.id,
        slug: draftSlug,
        name: "Verification Config Draft",
        description: "Must not be configurable.",
        category: "desks",
        basePriceMinor: 1_000_000,
        status: "DRAFT",
      },
    });
    const draftReply = await post(baseUrl, "/api/v1/configurations/validate", {
      ...validBody(defaults),
      productId: draft.id,
    });
    equals("draft product status", draftReply.status, 404);

    section("Malformed requests use the error envelope");
    const badUuid = await post(baseUrl, "/api/v1/configurations/validate", {
      ...validBody(defaults),
      productId: "not-a-uuid",
    });
    equals("bad product id status", badUuid.status, 400);
    equals("bad product id code", errorCode(badUuid), "VALIDATION_ERROR");

    const badJson = await post(baseUrl, "/api/v1/configurations/validate", "{ nope");
    equals("malformed JSON status", badJson.status, 400);
    equals("malformed JSON code", errorCode(badJson), "VALIDATION_ERROR");

    section("Compatibility rules are enforced");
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
      "/api/v1/configurations/validate",
      validBody({ ...defaults, finish: "black", hardware: "brass" }),
    );
    equals("denied combination status", denied.status, 400);
    check(
      "denied combination code",
      violationsOf(denied).some(
        (violation) =>
          violation.code === "INCOMPATIBLE_COMBINATION" &&
          violation.group === "hardware" &&
          violation.option === "brass",
      ),
      JSON.stringify(violationsOf(denied)),
    );
    check(
      "denied combination explains itself",
      (violationsOf(denied)[0]?.message ?? "").includes("Matte black"),
      violationsOf(denied)[0]?.message,
    );

    const allowed = await post(
      baseUrl,
      "/api/v1/configurations/validate",
      validBody({ ...defaults, finish: "black", hardware: "steel" }),
    );
    equals("other hardware stays valid", allowed.status, 200);

    const requiresRule = await prisma.compatibilityRule.create({
      data: {
        productId: product.id,
        ruleDefinition: {
          all: [
            {
              if: { group: "storage", option: "seven_drawers" },
              then: { requires: [{ group: "finish", allow: ["walnut"] }] },
            },
          ],
        },
      },
    });
    createdRuleIds.push(requiresRule.id);

    const required = await post(
      baseUrl,
      "/api/v1/configurations/validate",
      validBody({ ...defaults, storage: "seven_drawers" }),
    );
    equals("requires violation status", required.status, 400);
    check(
      "requires violation code",
      violationsOf(required).some(
        (violation) =>
          violation.code === "INCOMPATIBLE_COMBINATION" && violation.group === "finish",
      ),
      JSON.stringify(violationsOf(required)),
    );

    const satisfied = await post(
      baseUrl,
      "/api/v1/configurations/validate",
      validBody({ ...defaults, storage: "seven_drawers", finish: "walnut" }),
    );
    equals("requirement satisfied stays valid", satisfied.status, 200);

    const inactiveRule = await prisma.compatibilityRule.create({
      data: {
        productId: product.id,
        active: false,
        ruleDefinition: {
          all: [
            {
              if: { group: "finish", option: "oak" },
              then: { group: "hardware", deny: ["steel"] },
            },
          ],
        },
      },
    });
    createdRuleIds.push(inactiveRule.id);

    const inactiveReply = await post(
      baseUrl,
      "/api/v1/configurations/validate",
      validBody({ ...defaults, finish: "oak", hardware: "steel" }),
    );
    equals("inactive rule is ignored", inactiveReply.status, 200);

    const malformedRule = await prisma.compatibilityRule.create({
      data: { productId: product.id, ruleDefinition: { all: "nope" } },
    });
    createdRuleIds.push(malformedRule.id);

    const malformedReply = await post(
      baseUrl,
      "/api/v1/configurations/validate",
      validBody(defaults),
    );
    equals("malformed rule does not break validation", malformedReply.status, 200);

    const dimensionRule = await prisma.compatibilityRule.create({
      data: {
        productId: product.id,
        ruleDefinition: {
          all: [],
          dimensions: { widthMm: { min: 1200, max: 1800, step: 100 } },
        },
      },
    });
    createdRuleIds.push(dimensionRule.id);

    const withDimensions = (widthMm: number) => ({
      productId: product.id,
      schemaVersion: product.schemaVersion,
      configuration: { selections: defaults, dimensions: { widthMm } },
    });

    const outOfRange = await post(baseUrl, "/api/v1/configurations/validate", withDimensions(1810));
    equals("dimension out of range status", outOfRange.status, 400);
    check(
      "dimension out of range code",
      violationsOf(outOfRange).some((violation) => violation.code === "DIMENSION_OUT_OF_RANGE"),
      JSON.stringify(violationsOf(outOfRange)),
    );

    const offStep = await post(baseUrl, "/api/v1/configurations/validate", withDimensions(1250));
    equals("dimension off step status", offStep.status, 400);

    const inRange = await post(baseUrl, "/api/v1/configurations/validate", withDimensions(1600));
    equals("dimension in range status", inRange.status, 200);
    equals(
      "dimensions are normalized back",
      (inRange.body?.normalized as { dimensions?: unknown } | undefined)?.dimensions,
      { widthMm: 1600 },
    );

    section("Rate limiter");
    const headers = new Map<string, string>();
    const errors: unknown[] = [];
    const limiter = rateLimit({ windowMs: 60_000, max: 2 });
    const fakeRequest = { ip: "203.0.113.7" } as unknown as Request;
    const fakeResponse = {
      setHeader: (name: string, value: string) => headers.set(name.toLowerCase(), value),
    } as unknown as Response;
    const next: Parameters<RequestHandler>[2] = (error?: unknown) => {
      if (error) errors.push(error);
    };

    limiter(fakeRequest, fakeResponse, next);
    limiter(fakeRequest, fakeResponse, next);
    limiter(fakeRequest, fakeResponse, next);
    check("third request in the window is limited", errors.length === 1);
    check(
      "rate limit error is RATE_LIMITED",
      (errors[0] as { code?: string } | undefined)?.code === "RATE_LIMITED",
    );
    check("Retry-After is set", (headers.get("retry-after") ?? "").length > 0);
  } finally {
    if (createdRuleIds.length > 0) {
      await prisma.compatibilityRule
        .deleteMany({ where: { id: { in: createdRuleIds } } })
        .catch(() => undefined);
    }
    if (inactiveOptionId) {
      await prisma.option.delete({ where: { id: inactiveOptionId } }).catch(() => undefined);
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
  console.error("verify-configurations crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
