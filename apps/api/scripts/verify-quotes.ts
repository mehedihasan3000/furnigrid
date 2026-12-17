/**
 * Quote-workflow verification for Day 11.
 *
 * Run: pnpm quotes:verify
 * Through the Next.js proxy: pnpm quotes:verify --base-url http://localhost:3000
 *
 * Boots the real Express app on an ephemeral port unless `--base-url` is
 * supplied, signs in as the seeded demo customer and admin (cookie jars, real
 * Better Auth), and exercises POST /quotes, GET /me/quotes and
 * GET /me/quotes/:id. It checks snapshot ownership, required idempotency and
 * replay, per-customer key scoping, reference allocation, status history,
 * frozen estimate equality, pagination and every failure path. Every quote and
 * design it creates is deleted in `finally`.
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
  if (!headers.has("user-agent")) headers.set("user-agent", "FurniGrid-QuotesVerify/1.0");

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

/** Postgres JSONB reorders object keys, so compare contacts key by key. */
function sortedEntries(value: unknown): [string, unknown][] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
}

function key(label: string): string {
  return `verify-${label}-${randomUUID()}`;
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
    console.error("verify-quotes: SEED_DEMO_PASSWORD and SEED_ADMIN_PASSWORD are required.");
    process.exit(1);
  }

  const prisma = getPrisma();
  const workspace = await prisma.workspace.findUnique({
    where: { slug: "furnigrid" },
    select: { id: true },
  });
  if (!workspace) {
    console.error("verify-quotes: the demo workspace is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const product = await prisma.product.findUnique({
    where: { workspaceId_slug: { workspaceId: workspace.id, slug: "executive-desk" } },
    select: {
      id: true,
      name: true,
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
    console.error("verify-quotes: the Executive Desk is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const canonical = { finish: "walnut", hardware: "brass", storage: "seven_drawers" };
  const designBody = (selections: Record<string, string>, name?: string) => ({
    productId: product.id,
    schemaVersion: product.schemaVersion,
    configuration: { selections },
    ...(name ? { name } : {}),
  });

  const contact = {
    fullName: "Verification Customer",
    phone: "+92 300 7654321",
    city: "Karachi",
    email: "verify@example.com",
  };

  const demoJar = new CookieJar();
  const adminJar = new CookieJar();
  const createdQuoteIds: string[] = [];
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

    const demoUser = await prisma.user.findUnique({
      where: { email: "demo@furnigrid.pk" },
      select: { id: true },
    });
    const adminUser = await prisma.user.findUnique({
      where: { email: "admin@furnigrid.pk" },
      select: { id: true },
    });
    if (!demoUser || !adminUser) {
      console.error("verify-quotes: seeded users are missing. Run pnpm db:seed.");
      process.exit(1);
    }

    section("Quote routes are private");
    const anonymousCreate = await call(baseUrl, new CookieJar(), "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": key("anonymous") },
      body: JSON.stringify({ snapshotId: randomUUID(), contact }),
    });
    equals("anonymous create", anonymousCreate.status, 401);
    equals("anonymous create code", errorCode(anonymousCreate), "UNAUTHENTICATED");
    const anonymousList = await call(baseUrl, new CookieJar(), "/api/v1/me/quotes");
    equals("anonymous list", anonymousList.status, 401);
    const anonymousDetail = await call(
      baseUrl,
      new CookieJar(),
      `/api/v1/me/quotes/${randomUUID()}`,
    );
    equals("anonymous detail", anonymousDetail.status, 401);

    section("Prepare a snapshot to quote");
    const estimate = await call(baseUrl, demoJar, "/api/v1/pricing/estimate", {
      method: "POST",
      body: JSON.stringify(designBody(canonical)),
    });
    equals("estimate status", estimate.status, 200);
    const estimateTotal = estimate.body?.totalMinor as number;

    const saved = await call(baseUrl, demoJar, "/api/v1/me/designs", {
      method: "POST",
      body: JSON.stringify(designBody(canonical, "Quote verification desk")),
    });
    equals("snapshot save status", saved.status, 201);
    const snapshotId = String(saved.body?.snapshotId ?? "");
    const designId = String(saved.body?.designId ?? "");
    if (designId) createdDesignIds.push(designId);
    check("snapshot id is returned", snapshotId.length === 36, snapshotId);
    equals("snapshot price equals the estimate", saved.body?.price, {
      currency: "PKR",
      amountMinor: estimateTotal,
    });

    section("Idempotency-Key and body validation");
    const noKey = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      body: JSON.stringify({ snapshotId, contact }),
    });
    equals("missing Idempotency-Key is rejected", noKey.status, 400);
    equals("missing Idempotency-Key code", errorCode(noKey), "VALIDATION_ERROR");

    const badKey = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": "bad key with spaces" },
      body: JSON.stringify({ snapshotId, contact }),
    });
    equals("malformed Idempotency-Key is rejected", badKey.status, 400);
    equals("malformed Idempotency-Key code", errorCode(badKey), "VALIDATION_ERROR");

    const badPhone = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": key("bad-phone") },
      body: JSON.stringify({ snapshotId, contact: { ...contact, phone: "not-a-phone" } }),
    });
    equals("invalid phone is rejected", badPhone.status, 400);
    equals("invalid phone code", errorCode(badPhone), "VALIDATION_ERROR");

    const badEmail = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": key("bad-email") },
      body: JSON.stringify({ snapshotId, contact: { ...contact, email: "not-an-email" } }),
    });
    equals("invalid email is rejected", badEmail.status, 400);

    const badSnapshot = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": key("bad-snapshot") },
      body: JSON.stringify({ snapshotId: "not-a-uuid", contact }),
    });
    equals("malformed snapshot id is rejected", badSnapshot.status, 400);
    equals("malformed snapshot id code", errorCode(badSnapshot), "VALIDATION_ERROR");

    const quoteCountBefore = await prisma.quoteRequest.count();

    section("Snapshot ownership");
    const randomSnapshot = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": key("random-snapshot") },
      body: JSON.stringify({ snapshotId: randomUUID(), contact }),
    });
    equals("unknown snapshot is 404", randomSnapshot.status, 404);
    equals("unknown snapshot code", errorCode(randomSnapshot), "NOT_FOUND");

    const foreignSnapshot = await call(baseUrl, adminJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": key("foreign-snapshot") },
      body: JSON.stringify({ snapshotId, contact }),
    });
    equals("another customer's snapshot is 404", foreignSnapshot.status, 404);
    equals("foreign snapshot code", errorCode(foreignSnapshot), "NOT_FOUND");
    equals(
      "nothing was persisted by the failed attempts",
      await prisma.quoteRequest.count(),
      quoteCountBefore,
    );

    section("Submit a quote request");
    const year = new Date().getUTCFullYear();
    const prefix = `FG-${year}-`;
    const existingReferences = await prisma.quoteRequest.findMany({
      where: { reference: { startsWith: prefix } },
      select: { reference: true },
    });
    const highestBefore = existingReferences.reduce((max, row) => {
      const suffix = Number.parseInt(row.reference.slice(prefix.length), 10);
      return Number.isFinite(suffix) && suffix > max ? suffix : max;
    }, 0);

    const submitKey = key("submit");
    const submitBody = { snapshotId, contact, notes: "Please confirm delivery to Clifton." };
    const created = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": submitKey },
      body: JSON.stringify(submitBody),
    });
    equals("submit status is 201", created.status, 201);
    const quoteId = String(created.body?.id ?? "");
    const quoteReference = String(created.body?.reference ?? "");
    if (quoteId) createdQuoteIds.push(quoteId);
    check("quote id is a uuid", quoteId.length === 36, quoteId);
    check(
      "reference uses FG-<year>-<sequence>",
      new RegExp(`^FG-${year}-\\d{4,}$`).test(quoteReference),
      quoteReference,
    );
    equals(
      "reference increments the highest sequence",
      quoteReference,
      `${prefix}${String(highestBefore + 1).padStart(4, "0")}`,
    );
    equals("new quote starts SUBMITTED", created.body?.status, "SUBMITTED");
    equals("new quote is in PKR", created.body?.currency, "PKR");
    equals("new quote total equals the snapshot estimate", created.body?.totalMinor, estimateTotal);
    equals("new quote product", created.body?.productId, product.id);
    equals("new quote product name", created.body?.productName, product.name);
    equals("new quote points at the snapshot", created.body?.snapshotId, snapshotId);
    equals("new quote keeps notes", created.body?.notes, submitBody.notes);
    equals(
      "new quote keeps the contact copy",
      sortedEntries(created.body?.contact),
      sortedEntries(contact),
    );
    const createdHistory = (created.body?.statusHistory as Row[] | undefined) ?? [];
    equals("submission records one status event", createdHistory.length, 1);
    equals("first event has no previous status", createdHistory[0]?.fromStatus, null);
    equals("first event is SUBMITTED", createdHistory[0]?.toStatus, "SUBMITTED");
    const createdPrice = created.body?.price as Row | undefined;
    equals("quote carries the frozen estimate total", createdPrice?.totalMinor, estimateTotal);
    equals("quote carries the frozen base price", createdPrice?.basePriceMinor, 12_000_000);
    check(
      "quote carries the frozen adjustments",
      Array.isArray(createdPrice?.adjustments) && (createdPrice?.adjustments as Row[]).length > 0,
    );

    const stored = await prisma.quoteRequest.findUnique({
      where: { id: quoteId },
      select: {
        reference: true,
        userId: true,
        workspaceId: true,
        productId: true,
        snapshotId: true,
        status: true,
        contactJson: true,
        notes: true,
        idempotencyKey: true,
        history: {
          select: { fromStatus: true, toStatus: true, actorId: true, note: true },
        },
      },
    });
    equals("reference is stored", stored?.reference, quoteReference);
    equals("owner is stored", stored?.userId, demoUser.id);
    equals("workspace is stored", stored?.workspaceId, workspace.id);
    equals("product is stored", stored?.productId, product.id);
    equals("snapshot is stored", stored?.snapshotId, snapshotId);
    equals("status is stored", stored?.status, "SUBMITTED");
    equals("contact is stored", sortedEntries(stored?.contactJson), sortedEntries(contact));
    equals("notes are stored", stored?.notes, submitBody.notes);
    equals(
      "idempotency key is scoped to the customer",
      stored?.idempotencyKey,
      `${demoUser.id}:${submitKey}`,
    );
    equals("history is stored once", stored?.history.length, 1);
    equals("history actor is the customer", stored?.history[0]?.actorId, demoUser.id);

    section("Retries replay the original quote (FR-QUOTE-04)");
    const replaySame = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": submitKey },
      body: JSON.stringify(submitBody),
    });
    equals("replay returns 200, not 201", replaySame.status, 200);
    equals("replay returns the same quote id", replaySame.body?.id, quoteId);
    equals("replay returns the same reference", replaySame.body?.reference, quoteReference);

    const countAfterSubmit = await prisma.quoteRequest.count();
    const replayEdited = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": submitKey },
      body: JSON.stringify({
        snapshotId,
        contact: { ...contact, fullName: "Edited After Submit", city: "Multan" },
        notes: "Edited after the first success.",
      }),
    });
    equals("edited replay returns 200", replayEdited.status, 200);
    equals("edited replay keeps the original id", replayEdited.body?.id, quoteId);
    equals(
      "edited replay keeps the original contact",
      sortedEntries(replayEdited.body?.contact),
      sortedEntries(contact),
    );
    equals("edited replay keeps the original notes", replayEdited.body?.notes, submitBody.notes);
    equals("edited replay creates nothing", await prisma.quoteRequest.count(), countAfterSubmit);

    section("Reference sequence and per-customer keys");
    const secondKey = key("second");
    const second = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": secondKey },
      body: JSON.stringify({ snapshotId, contact, notes: "Second request for the same desk." }),
    });
    equals("second quote status", second.status, 201);
    if (second.body?.id) createdQuoteIds.push(String(second.body.id));
    check("second quote has a different id", second.body?.id !== quoteId);
    const secondReference = String(second.body?.reference ?? "");
    equals(
      "second reference increments again",
      secondReference,
      `${prefix}${String(highestBefore + 2).padStart(4, "0")}`,
    );

    // The admin reuses the same literal key and their own snapshot: keys are
    // scoped per customer, so this is a new quote for the admin, not a replay.
    const adminDesign = await call(baseUrl, adminJar, "/api/v1/me/designs", {
      method: "POST",
      body: JSON.stringify(designBody(canonical, "Admin quote verification desk")),
    });
    equals("admin snapshot save status", adminDesign.status, 201);
    const adminDesignId = String(adminDesign.body?.designId ?? "");
    const adminSnapshotId = String(adminDesign.body?.snapshotId ?? "");
    if (adminDesignId) createdDesignIds.push(adminDesignId);

    const demoQuotingAdminSnapshot = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": key("cross-user-snapshot") },
      body: JSON.stringify({ snapshotId: adminSnapshotId, contact }),
    });
    equals("quoting another customer's snapshot is 404", demoQuotingAdminSnapshot.status, 404);

    const adminSameKey = await call(baseUrl, adminJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": submitKey },
      body: JSON.stringify({
        snapshotId: adminSnapshotId,
        contact: { ...contact, fullName: "Admin Test" },
      }),
    });
    equals("same key by another customer creates their own quote", adminSameKey.status, 201);
    const adminQuoteId = String(adminSameKey.body?.id ?? "");
    if (adminQuoteId) createdQuoteIds.push(adminQuoteId);
    check("admin quote has a distinct id", adminQuoteId !== quoteId);
    check("admin quote has a distinct reference", adminSameKey.body?.reference !== quoteReference);
    const adminStored = await prisma.quoteRequest.findUnique({
      where: { id: adminQuoteId },
      select: { userId: true, idempotencyKey: true },
    });
    equals("admin quote belongs to the admin", adminStored?.userId, adminUser.id);
    equals(
      "admin key is stored under the admin namespace",
      adminStored?.idempotencyKey,
      `${adminUser.id}:${submitKey}`,
    );

    section("Customer quote list (FR-QUOTE-07)");
    const list = await call(baseUrl, demoJar, "/api/v1/me/quotes");
    equals("list status", list.status, 200);
    const summaries = (list.body?.data as Row[] | undefined) ?? [];
    const mine = summaries.find((item) => item.id === quoteId);
    check("the new quote is listed", Boolean(mine), JSON.stringify(summaries));
    equals("summary reference", mine?.reference, quoteReference);
    equals("summary status", mine?.status, "SUBMITTED");
    equals("summary total", mine?.totalMinor, estimateTotal);
    equals("summary currency", mine?.currency, "PKR");
    equals("summary product name", mine?.productName, product.name);
    equals("summary carries no contact details", mine ? Object.keys(mine).sort() : [], [
      "createdAt",
      "currency",
      "id",
      "productId",
      "productName",
      "reference",
      "status",
      "totalMinor",
    ]);
    check(
      "the seeded quotes are listed",
      summaries.some((item) => item.reference === "FG-2026-0001") &&
        summaries.some((item) => item.reference === "FG-2026-0002"),
      JSON.stringify(summaries.map((item) => item.reference)),
    );
    check(
      "the admin's quote is not in the customer list",
      !summaries.some((item) => item.id === adminQuoteId),
    );
    const sortedNewestFirst = summaries.every((item, index) => {
      if (index === 0) return true;
      const previous = new Date(String(summaries[index - 1]?.createdAt ?? "")).getTime();
      const current = new Date(String(item.createdAt)).getTime();
      return previous >= current;
    });
    check("list is newest first", sortedNewestFirst);

    const adminList = await call(baseUrl, adminJar, "/api/v1/me/quotes");
    equals("admin list status", adminList.status, 200);
    const adminSummaries = (adminList.body?.data as Row[] | undefined) ?? [];
    check(
      "the customer's quotes are not in the admin list",
      !adminSummaries.some((item) => item.id === quoteId || item.id === String(second.body?.id)),
    );
    check(
      "the admin sees their own quote",
      adminSummaries.some((item) => item.id === adminQuoteId),
    );

    section("Cursor pagination");
    const firstPage = await call(baseUrl, demoJar, "/api/v1/me/quotes?limit=1");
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
      `/api/v1/me/quotes?limit=1&cursor=${encodeURIComponent(String(cursor))}`,
    );
    equals("second page status", secondPage.status, 200);
    const firstId = (firstPage.body?.data as Row[] | undefined)?.[0]?.id;
    const secondId = (secondPage.body?.data as Row[] | undefined)?.[0]?.id;
    check(
      "pages do not overlap",
      firstId !== secondId,
      `${String(firstId)} vs ${String(secondId)}`,
    );

    const badCursor = await call(baseUrl, demoJar, "/api/v1/me/quotes?cursor=nope");
    equals("malformed cursor", badCursor.status, 400);
    equals("malformed cursor code", errorCode(badCursor), "VALIDATION_ERROR");
    const expiredCursor = await call(
      baseUrl,
      demoJar,
      `/api/v1/me/quotes?cursor=${Buffer.from(String(adminQuoteId)).toString("base64url")}`,
    );
    equals("another customer's cursor is rejected", expiredCursor.status, 400);
    const tooMany = await call(baseUrl, demoJar, "/api/v1/me/quotes?limit=101");
    equals("limit over the cap", tooMany.status, 400);

    section("Quote detail and ownership");
    const detail = await call(baseUrl, demoJar, `/api/v1/me/quotes/${quoteId}`);
    equals("detail status", detail.status, 200);
    equals("detail reference", detail.body?.reference, quoteReference);
    equals(
      "detail keeps the contact copy",
      sortedEntries(detail.body?.contact),
      sortedEntries(contact),
    );
    equals("detail keeps the notes", detail.body?.notes, submitBody.notes);
    equals("detail keeps the snapshot", detail.body?.snapshotId, snapshotId);
    equals(
      "detail price equals the estimate",
      (detail.body?.price as Row | undefined)?.totalMinor,
      estimateTotal,
    );
    const detailHistory = (detail.body?.statusHistory as Row[] | undefined) ?? [];
    equals("detail history has one event", detailHistory.length, 1);
    check(
      "history events expose no internal actor id",
      detailHistory.every((event) => !("actorId" in event)),
      JSON.stringify(detailHistory),
    );

    const snapshotRow = await prisma.designSnapshot.findUnique({
      where: { id: snapshotId },
      select: { priceSnapshotJson: true },
    });
    // Snapshots keep the full estimate (including pricedAt); the public quote
    // contract exposes `snapshotPriceSchema`, which omits the unused timestamp.
    const snapshotPrice = (snapshotRow?.priceSnapshotJson as { price?: Row } | null)?.price ?? {};
    const { pricedAt: _pricedAt, ...frozenPrice } = snapshotPrice;
    equals(
      "quote price is the frozen snapshot price",
      sortedEntries(detail.body?.price),
      sortedEntries(frozenPrice),
    );

    const seededQuoted = summaries.find((item) => item.reference === "FG-2026-0002");
    check("seeded QUOTED quote is listed", Boolean(seededQuoted));
    if (seededQuoted) {
      const seededDetail = await call(
        baseUrl,
        demoJar,
        `/api/v1/me/quotes/${String(seededQuoted.id)}`,
      );
      equals("seeded quote detail status", seededDetail.status, 200);
      equals("seeded quote status is QUOTED", seededDetail.body?.status, "QUOTED");
      const seededHistory = (seededDetail.body?.statusHistory as Row[] | undefined) ?? [];
      check(
        "seeded history shows the progression",
        seededHistory.length >= 3 &&
          seededHistory[0]?.toStatus === "SUBMITTED" &&
          seededHistory.at(-1)?.toStatus === "QUOTED",
        JSON.stringify(seededHistory.map((event) => event.toStatus)),
      );
    }

    const randomDetail = await call(baseUrl, demoJar, `/api/v1/me/quotes/${randomUUID()}`);
    equals("random quote id is 404", randomDetail.status, 404);
    equals("random quote id code", errorCode(randomDetail), "NOT_FOUND");
    const badDetail = await call(baseUrl, demoJar, "/api/v1/me/quotes/not-a-uuid");
    equals("non-uuid quote id is 400", badDetail.status, 400);
    equals("non-uuid quote id code", errorCode(badDetail), "VALIDATION_ERROR");

    section("One customer cannot read another's quote");
    const foreignRead = await call(baseUrl, adminJar, `/api/v1/me/quotes/${quoteId}`);
    equals("admin reading the customer's quote", foreignRead.status, 404);
    equals("foreign read code", errorCode(foreignRead), "NOT_FOUND");
    const foreignReadBack = await call(baseUrl, demoJar, `/api/v1/me/quotes/${adminQuoteId}`);
    equals("customer reading the admin's quote", foreignReadBack.status, 404);
  } finally {
    if (createdQuoteIds.length > 0) {
      await prisma.quoteRequest
        .deleteMany({ where: { id: { in: createdQuoteIds } } })
        .catch(() => undefined);
    }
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
  console.error("verify-quotes crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
