/**
 * Saved-design verification for Day 10.
 *
 * Run: pnpm designs:verify
 * Through the Next.js proxy: pnpm designs:verify --base-url http://localhost:3000
 *
 * Boots the real Express app on an ephemeral port unless `--base-url` is
 * supplied, signs in with the seeded demo customer (cookie jar, real Better
 * Auth), and exercises save / list / reopen. It checks the persisted snapshot
 * row, the exact equality between the saved price and the live estimate, the
 * ownership boundary (the admin cannot read the customer's design), cursor
 * pagination, and the failure paths. Every design it creates is deleted in
 * `finally`.
 */

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { disconnectPrisma, getPrisma } from "@furnigrid/database";

import { createApp } from "../src/app.js";
import { env } from "../src/env.js";

type Row = Record<string, unknown>;
type Json = Row | null;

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

class CookieJar {
  private cookies = new Map<string, string>();

  absorb(response: Response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair, ...attributes] = raw.split(";");
      const separator = pair.indexOf("=");
      if (separator < 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired =
        value === "" || attributes.some((attribute) => /^max-age=0$/i.test(attribute.trim()));
      if (expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  header(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  }
}

type Reply = {
  status: number;
  body: Json;
  rawBody: string;
};

async function call(
  baseUrl: string,
  jar: CookieJar,
  path: string,
  init: RequestInit = {},
): Promise<Reply> {
  const headers = new Headers(init.headers);
  headers.set("origin", env.webOrigin);
  if (jar.header()) headers.set("cookie", jar.header());
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (!headers.has("user-agent")) headers.set("user-agent", "FurniGrid-DesignsVerify/1.0");

  const response = await fetch(new URL(path, baseUrl), { ...init, headers, redirect: "manual" });
  jar.absorb(response);

  const rawBody = await response.text();
  let body: Json = null;
  if (rawBody) {
    try {
      body = JSON.parse(rawBody) as Json;
    } catch {
      body = null;
    }
  }
  return { status: response.status, body, rawBody };
}

function errorCode(reply: Reply): unknown {
  return (reply.body?.error as Row | undefined)?.code;
}

function violationsOf(reply: Reply): Row[] {
  return (reply.body?.violations as Row[] | undefined) ?? [];
}

/** Postgres JSONB reorders object keys, so compare selections key by key. */
function sortedEntries(value: unknown): [string, unknown][] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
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

  const demoPassword = process.env.SEED_DEMO_PASSWORD ?? "";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "";
  if (!demoPassword || !adminPassword) {
    console.error("verify-designs: SEED_DEMO_PASSWORD and SEED_ADMIN_PASSWORD are required.");
    process.exit(1);
  }

  const prisma = getPrisma();
  const workspace = await prisma.workspace.findUnique({
    where: { slug: "furnigrid" },
    select: { id: true },
  });
  if (!workspace) {
    console.error("verify-designs: the demo workspace is not seeded. Run pnpm db:seed.");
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
          key: true,
          options: {
            where: { active: true },
            orderBy: { sortOrder: "asc" },
            select: { key: true },
          },
        },
      },
    },
  });
  if (!product) {
    console.error("verify-designs: the Executive Desk is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const groups = product.optionGroups.filter((group) => group.options.length > 0);
  const defaults = Object.fromEntries(
    groups.map((group) => [group.key, group.options[0]?.key ?? ""]),
  );
  const canonical = { finish: "walnut", hardware: "brass", storage: "seven_drawers" };
  const designBody = (selections: Record<string, string>, name?: string) => ({
    productId: product.id,
    schemaVersion: product.schemaVersion,
    configuration: { selections },
    ...(name ? { name } : {}),
  });

  const demoJar = new CookieJar();
  const adminJar = new CookieJar();
  const createdDesignIds: string[] = [];

  try {
    section("Reachability");
    const health = await fetch(new URL("/api/v1/health", baseUrl));
    equals("health is 200", health.status, 200);

    section("Sign-in");
    const demoLogin = await call(baseUrl, demoJar, "/api/v1/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email: "demo@furnigrid.pk", password: demoPassword }),
    });
    equals("demo sign-in", demoLogin.status, 200);
    const adminLogin = await call(baseUrl, adminJar, "/api/v1/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email: "admin@furnigrid.pk", password: adminPassword }),
    });
    equals("admin sign-in", adminLogin.status, 200);

    section("Design routes are private");
    const anonymousCreate = await call(baseUrl, new CookieJar(), "/api/v1/me/designs", {
      method: "POST",
      body: JSON.stringify(designBody(defaults)),
    });
    equals("anonymous save", anonymousCreate.status, 401);
    equals("anonymous save code", errorCode(anonymousCreate), "UNAUTHENTICATED");
    const anonymousList = await call(baseUrl, new CookieJar(), "/api/v1/me/designs");
    equals("anonymous list", anonymousList.status, 401);
    const anonymousDetail = await call(
      baseUrl,
      new CookieJar(),
      `/api/v1/me/designs/${randomUUID()}`,
    );
    equals("anonymous detail", anonymousDetail.status, 401);

    section("The live estimate is the only price");
    const estimate = await call(baseUrl, demoJar, "/api/v1/pricing/estimate", {
      method: "POST",
      body: JSON.stringify({
        productId: product.id,
        schemaVersion: product.schemaVersion,
        configuration: { selections: canonical },
      }),
    });
    equals("estimate status", estimate.status, 200);
    const estimateTotal = estimate.body?.totalMinor as number;

    section("Save a design snapshot");
    const saved = await call(baseUrl, demoJar, "/api/v1/me/designs", {
      method: "POST",
      body: JSON.stringify(designBody(canonical, "Verification desk")),
    });
    equals("save status", saved.status, 201);
    const designId = String(saved.body?.designId ?? "");
    const snapshotId = String(saved.body?.snapshotId ?? "");
    check("design id is returned", designId.length === 36, designId);
    check("snapshot id is returned", snapshotId.length === 36, snapshotId);
    if (designId) createdDesignIds.push(designId);
    equals("saved price equals the estimate", saved.body?.price, {
      currency: "PKR",
      amountMinor: estimateTotal,
    });

    const row = await prisma.design.findUnique({
      where: { id: designId },
      select: {
        name: true,
        currentSnapshotId: true,
        snapshots: {
          select: {
            id: true,
            schemaVersion: true,
            configurationJson: true,
            priceSnapshotJson: true,
          },
        },
      },
    });
    equals("name is stored", row?.name, "Verification desk");
    equals("current snapshot points at the new snapshot", row?.currentSnapshotId, snapshotId);
    equals("exactly one snapshot", row?.snapshots.length, 1);
    equals(
      "snapshot configuration is the normalized selection",
      sortedEntries(
        (row?.snapshots[0]?.configurationJson as { selections?: unknown } | undefined)?.selections,
      ),
      sortedEntries(canonical),
    );
    const storedPrice = (
      row?.snapshots[0]?.priceSnapshotJson as
        | { price?: { totalMinor?: number; priceRuleVersion?: number }; productSlug?: string }
        | undefined
    )?.price;
    equals("snapshot price total", storedPrice?.totalMinor, estimateTotal);
    check("snapshot keeps the rule version", typeof storedPrice?.priceRuleVersion === "number");
    equals(
      "snapshot records the product slug",
      (row?.snapshots[0]?.priceSnapshotJson as { productSlug?: string } | undefined)?.productSlug,
      "executive-desk",
    );

    section("Reopen shows identical selections and price");
    const detail = await call(baseUrl, demoJar, `/api/v1/me/designs/${designId}`);
    equals("detail status", detail.status, 200);
    equals("detail name", detail.body?.name, "Verification desk");
    equals("detail product slug", detail.body?.productSlug, "executive-desk");
    equals("detail total equals the estimate", detail.body?.totalMinor, estimateTotal);
    const latestSnapshot = (detail.body?.snapshots as Row[] | undefined)?.[0];
    equals(
      "reopened selections are identical",
      sortedEntries(
        (latestSnapshot?.configuration as { selections?: unknown } | undefined)?.selections,
      ),
      sortedEntries(canonical),
    );
    equals(
      "reopened total is identical",
      (latestSnapshot?.price as { totalMinor?: unknown } | undefined)?.totalMinor,
      estimateTotal,
    );

    const list = await call(baseUrl, demoJar, "/api/v1/me/designs");
    equals("list status", list.status, 200);
    const summaries = (list.body?.data as Row[] | undefined) ?? [];
    const summary = summaries.find((item) => item.id === designId);
    check("the new design is listed", Boolean(summary), JSON.stringify(summaries));
    equals("summary total", summary?.totalMinor, estimateTotal);
    equals("summary product slug", summary?.productSlug, "executive-desk");
    equals("summary currency", summary?.currency, "PKR");
    check(
      "the seeded design is listed too",
      summaries.some((item) => item.name === "Study desk"),
      JSON.stringify(summaries.map((item) => item.name)),
    );

    section("Default name and multiple saves");
    const unnamed = await call(baseUrl, demoJar, "/api/v1/me/designs", {
      method: "POST",
      body: JSON.stringify(designBody(defaults)),
    });
    equals("second save status", unnamed.status, 201);
    if (unnamed.body?.designId) createdDesignIds.push(String(unnamed.body.designId));
    const unnamedRow = await prisma.design.findUnique({
      where: { id: String(unnamed.body?.designId) },
      select: { name: true },
    });
    equals("default name is Untitled design", unnamedRow?.name, "Untitled design");
    equals("default selections price", unnamed.body?.price, {
      currency: "PKR",
      amountMinor: (
        await call(baseUrl, demoJar, "/api/v1/pricing/estimate", {
          method: "POST",
          body: JSON.stringify(designBody(defaults)),
        })
      ).body?.totalMinor,
    });

    section("Invalid configurations are never saved");
    const countBefore = await prisma.design.count();
    const invalid = await call(baseUrl, demoJar, "/api/v1/me/designs", {
      method: "POST",
      body: JSON.stringify(designBody({ finish: "marble" })),
    });
    equals("invalid save status", invalid.status, 400);
    equals("invalid save flag", invalid.body?.valid, false);
    check(
      "invalid save explains itself",
      violationsOf(invalid).some((violation) => violation.code === "OPTION_NOT_AVAILABLE"),
      JSON.stringify(violationsOf(invalid)),
    );
    equals("nothing was persisted", await prisma.design.count(), countBefore);

    section("Unreadable products and designs");
    const unknownProduct = await call(baseUrl, demoJar, "/api/v1/me/designs", {
      method: "POST",
      body: JSON.stringify({ ...designBody(defaults), productId: randomUUID() }),
    });
    equals("unknown product status", unknownProduct.status, 404);
    equals("unknown product code", errorCode(unknownProduct), "NOT_FOUND");

    const randomDetail = await call(baseUrl, demoJar, `/api/v1/me/designs/${randomUUID()}`);
    equals("random design id", randomDetail.status, 404);
    const badDetail = await call(baseUrl, demoJar, "/api/v1/me/designs/not-a-uuid");
    equals("non-uuid design id", badDetail.status, 400);
    equals("non-uuid design id code", errorCode(badDetail), "VALIDATION_ERROR");

    section("One customer cannot read another's design");
    const foreign = await call(baseUrl, adminJar, `/api/v1/me/designs/${designId}`);
    equals("admin reading the customer's design", foreign.status, 404);
    const adminList = await call(baseUrl, adminJar, "/api/v1/me/designs");
    equals("admin list status", adminList.status, 200);
    check(
      "the customer's design is not in the admin list",
      !((adminList.body?.data as Row[] | undefined) ?? []).some((item) => item.id === designId),
    );

    section("Cursor pagination");
    const firstPage = await call(baseUrl, demoJar, "/api/v1/me/designs?limit=1");
    equals("first page status", firstPage.status, 200);
    equals("first page size", ((firstPage.body?.data as Row[] | undefined) ?? []).length, 1);
    const cursor = firstPage.body?.nextCursor;
    check(
      "a next cursor is returned",
      typeof cursor === "string" && cursor.length > 0,
      String(cursor),
    );
    check("the cursor is opaque", !String(cursor).includes("-"), String(cursor));
    const secondPage = await call(
      baseUrl,
      demoJar,
      `/api/v1/me/designs?limit=1&cursor=${encodeURIComponent(String(cursor))}`,
    );
    equals("second page status", secondPage.status, 200);
    const firstId = (firstPage.body?.data as Row[] | undefined)?.[0]?.id;
    const secondId = (secondPage.body?.data as Row[] | undefined)?.[0]?.id;
    check(
      "pages do not overlap",
      firstId !== secondId,
      `${String(firstId)} vs ${String(secondId)}`,
    );

    const badCursor = await call(baseUrl, demoJar, "/api/v1/me/designs?cursor=nope");
    equals("malformed cursor", badCursor.status, 400);
    equals("malformed cursor code", errorCode(badCursor), "VALIDATION_ERROR");
    const unknownCursor = await call(
      baseUrl,
      demoJar,
      `/api/v1/me/designs?cursor=${Buffer.from(randomUUID()).toString("base64url")}`,
    );
    equals("unknown cursor", unknownCursor.status, 400);

    const tooMany = await call(baseUrl, demoJar, "/api/v1/me/designs?limit=101");
    equals("limit over the cap", tooMany.status, 400);
  } finally {
    if (createdDesignIds.length > 0) {
      await prisma.design
        .deleteMany({ where: { id: { in: createdDesignIds } } })
        .catch(() => undefined);
    }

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
  console.error("verify-designs crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
