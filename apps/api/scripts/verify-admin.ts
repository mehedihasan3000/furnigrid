/**
 * Admin workspace verification for Day 12.
 *
 * Run: pnpm admin:verify
 * Through the Next.js proxy: pnpm admin:verify --base-url http://localhost:3000
 *
 * Boots the real Express app on an ephemeral port unless `--base-url` is
 * supplied, signs in as the seeded demo customer and admin (cookie jars, real
 * Better Auth), and exercises the admin catalogue/pricing management and quote
 * review/status routes. It checks authorization, validation, audit entries,
 * price rule versioning, frozen quote snapshots, status transitions, cursor
 * pagination, and every failure path. Created rows are deleted and the seeded
 * desk's price state is restored in `finally`.
 */

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { disconnectPrisma, getPrisma, type Prisma } from "@furnigrid/database";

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
  if (!headers.has("user-agent")) headers.set("user-agent", "FurniGrid-AdminVerify/1.0");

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

function idKey(label: string): string {
  return `verify-admin-${label}-${randomUUID()}`;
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
    console.error("verify-admin: SEED_DEMO_PASSWORD and SEED_ADMIN_PASSWORD are required.");
    process.exit(1);
  }

  const prisma = getPrisma();
  const workspace = await prisma.workspace.findUnique({
    where: { slug: "furnigrid" },
    select: { id: true },
  });
  if (!workspace) {
    console.error("verify-admin: the demo workspace is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const desk = await prisma.product.findUnique({
    where: { workspaceId_slug: { workspaceId: workspace.id, slug: "executive-desk" } },
    select: {
      id: true,
      name: true,
      description: true,
      category: true,
      basePriceMinor: true,
      status: true,
      schemaVersion: true,
      priceRules: {
        orderBy: { version: "asc" },
        select: { id: true, ruleType: true, version: true, active: true, ruleDefinition: true },
      },
      optionGroups: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          key: true,
          label: true,
          required: true,
          sortOrder: true,
          options: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              key: true,
              label: true,
              priceAdjustmentMinor: true,
              active: true,
              sortOrder: true,
            },
          },
        },
      },
    },
  });
  if (!desk) {
    console.error("verify-admin: the Executive Desk is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const walnutOption = desk.optionGroups
    .flatMap((group) => group.options)
    .find((option) => option.key === "walnut");
  if (!walnutOption) {
    console.error("verify-admin: the seeded walnut option is missing. Run pnpm db:seed.");
    process.exit(1);
  }

  const canonical = { finish: "walnut", hardware: "brass", storage: "seven_drawers" };
  const designBody = (selections: Record<string, string>, name?: string) => ({
    productId: desk.id,
    schemaVersion: desk.schemaVersion,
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
  const anonymousJar = new CookieJar();

  const startedAt = new Date();
  const createdAuditIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdQuoteIds: string[] = [];
  const createdDesignIds: string[] = [];

  const originalDesk = {
    name: desk.name,
    description: desk.description,
    category: desk.category,
    basePriceMinor: desk.basePriceMinor,
    status: desk.status,
    priceRules: desk.priceRules,
    options: desk.optionGroups.flatMap((group) => group.options),
  };

  const demoUser = await prisma.user.findUnique({
    where: { email: "demo@furnigrid.pk" },
    select: { id: true },
  });
  const adminUser = await prisma.user.findUnique({
    where: { email: "admin@furnigrid.pk" },
    select: { id: true },
  });
  if (!demoUser || !adminUser) {
    console.error("verify-admin: seeded users are missing. Run pnpm db:seed.");
    process.exit(1);
  }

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

    section("Admin routes require an admin session");
    const anonymousChecks: [string, string, RequestInit?][] = [
      ["overview", "/api/v1/admin/overview"],
      ["analytics", "/api/v1/admin/analytics/summary"],
      ["products list", "/api/v1/admin/products"],
      [
        "product create",
        "/api/v1/admin/products",
        {
          method: "POST",
          body: JSON.stringify({
            name: "Anonymous product",
            slug: "anonymous-product",
            description: "Nope",
            category: "desks",
            basePriceMinor: 1000,
          }),
        },
      ],
      [
        "product update",
        `/api/v1/admin/products/${desk.id}`,
        { method: "PATCH", body: JSON.stringify({ name: "Nope" }) },
      ],
      ["product publish", `/api/v1/admin/products/${desk.id}/publish`, { method: "POST" }],
      [
        "option group create",
        `/api/v1/admin/products/${desk.id}/option-groups`,
        {
          method: "POST",
          body: JSON.stringify({ key: "nope", label: "Nope" }),
        },
      ],
      ["quotes list", "/api/v1/admin/quotes"],
      ["quote detail", `/api/v1/admin/quotes/${randomUUID()}`],
      [
        "quote status",
        `/api/v1/admin/quotes/${randomUUID()}/status`,
        { method: "PATCH", body: JSON.stringify({ status: "UNDER_REVIEW" }) },
      ],
    ];
    for (const [label, path, init] of anonymousChecks) {
      const reply = await call(baseUrl, anonymousJar, path, init);
      equals(`anonymous ${label} is 401`, reply.status, 401);
      equals(`anonymous ${label} code`, errorCode(reply), "UNAUTHENTICATED");
    }

    const customerChecks: [string, string, RequestInit?][] = [
      ["overview", "/api/v1/admin/overview"],
      ["analytics", "/api/v1/admin/analytics/summary"],
      ["products list", "/api/v1/admin/products"],
      [
        "product create",
        "/api/v1/admin/products",
        {
          method: "POST",
          body: JSON.stringify({
            name: "Customer product",
            slug: "customer-product",
            description: "Nope",
            category: "desks",
            basePriceMinor: 1000,
          }),
        },
      ],
      [
        "product update",
        `/api/v1/admin/products/${desk.id}`,
        { method: "PATCH", body: JSON.stringify({ basePriceMinor: 1 }) },
      ],
      ["product publish", `/api/v1/admin/products/${desk.id}/publish`, { method: "POST" }],
      [
        "option group create",
        `/api/v1/admin/products/${desk.id}/option-groups`,
        { method: "POST", body: JSON.stringify({ key: "nope", label: "Nope" }) },
      ],
      [
        "option group update",
        `/api/v1/admin/option-groups/${desk.optionGroups[0]?.id ?? randomUUID()}`,
        { method: "PATCH", body: JSON.stringify({ label: "Nope" }) },
      ],
      [
        "option create",
        `/api/v1/admin/option-groups/${desk.optionGroups[0]?.id ?? randomUUID()}/options`,
        {
          method: "POST",
          body: JSON.stringify({ key: "nope", label: "Nope", priceAdjustmentMinor: 0 }),
        },
      ],
      [
        "option update",
        `/api/v1/admin/options/${walnutOption.id}`,
        { method: "PATCH", body: JSON.stringify({ priceAdjustmentMinor: 1 }) },
      ],
      ["quotes list", "/api/v1/admin/quotes"],
      ["quotes filter", "/api/v1/admin/quotes?status=SUBMITTED"],
      ["quote detail", `/api/v1/admin/quotes/${randomUUID()}`],
      [
        "quote status",
        `/api/v1/admin/quotes/${randomUUID()}/status`,
        { method: "PATCH", body: JSON.stringify({ status: "UNDER_REVIEW" }) },
      ],
    ];
    let customerDenied = 0;
    for (const [label, path, init] of customerChecks) {
      const reply = await call(baseUrl, demoJar, path, init);
      if (reply.status === 403 && errorCode(reply) === "FORBIDDEN") customerDenied += 1;
      else fail(`customer ${label} is forbidden`, `status ${reply.status}, body ${reply.rawBody}`);
    }
    equals("customer is denied on every admin route", customerDenied, customerChecks.length);

    section("Overview and analytics");
    const overview = await call(baseUrl, adminJar, "/api/v1/admin/overview");
    equals("admin overview is 200", overview.status, 200);
    equals(
      "overview product count matches the workspace",
      overview.body?.products,
      await prisma.product.count({ where: { workspaceId: workspace.id } }),
    );
    equals(
      "overview quote count matches the workspace",
      overview.body?.quoteRequests,
      await prisma.quoteRequest.count({ where: { workspaceId: workspace.id } }),
    );

    const analytics = await call(baseUrl, adminJar, "/api/v1/admin/analytics/summary");
    equals("analytics summary is 200", analytics.status, 200);
    const byStatus = analytics.body?.quotesByStatus as Row | undefined;
    const statusKeys = ["SUBMITTED", "UNDER_REVIEW", "QUOTED", "ACCEPTED", "DECLINED", "CLOSED"];
    equals(
      "analytics breaks quotes down by every status",
      byStatus ? Object.keys(byStatus).sort() : [],
      [...statusKeys].sort(),
    );
    equals(
      "analytics open quotes are SUBMITTED + UNDER_REVIEW",
      analytics.body?.openQuotes,
      Number(byStatus?.SUBMITTED ?? 0) + Number(byStatus?.UNDER_REVIEW ?? 0),
    );
    equals(
      "analytics quotes total matches overview",
      statusKeys.reduce((sum, status) => sum + Number(byStatus?.[status] ?? 0), 0),
      overview.body?.quoteRequests,
    );
    equals(
      "analytics published products matches overview",
      analytics.body?.publishedProducts,
      overview.body?.publishedProducts,
    );
    equals("analytics designs matches overview", analytics.body?.designs, overview.body?.designs);

    section("Admin product list");
    const productList = await call(baseUrl, adminJar, "/api/v1/admin/products");
    equals("admin product list is 200", productList.status, 200);
    const listed = (productList.body?.data as Row[] | undefined) ?? [];
    const listedDesk = listed.find((product) => product.id === desk.id);
    check("seeded executive desk is listed", Boolean(listedDesk));
    equals("desk base price is integer paisa", listedDesk?.basePrice, {
      currency: "PKR",
      amountMinor: 12_000_000,
    });
    equals(
      "desk option group count",
      Array.isArray(listedDesk?.optionGroups) ? (listedDesk?.optionGroups as Row[]).length : -1,
      3,
    );
    check(
      "admin list includes status, timestamps, and options",
      typeof listedDesk?.status === "string" &&
        typeof listedDesk?.createdAt === "string" &&
        typeof listedDesk?.updatedAt === "string" &&
        ((listedDesk?.optionGroups as Row[] | undefined) ?? []).every(
          (group) => Array.isArray(group.options) && (group.options as Row[]).length > 0,
        ),
      JSON.stringify(listedDesk),
    );

    section("Staging the quote fixture before repricing");
    const designSaved = await call(baseUrl, demoJar, "/api/v1/me/designs", {
      method: "POST",
      body: JSON.stringify(designBody(canonical, "Admin verify quote desk")),
    });
    equals("design saved for quote", designSaved.status, 201);
    const snapshotId = String(designSaved.body?.snapshotId ?? "");
    const designId = String(designSaved.body?.designId ?? "");
    if (designId) createdDesignIds.push(designId);
    equals("baseline snapshot total is the seeded estimate", designSaved.body?.price, {
      currency: "PKR",
      amountMinor: 16_200_000,
    });

    const quoteKey = idKey("quote");
    const submittedQuote = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": quoteKey },
      body: JSON.stringify({
        snapshotId,
        contact,
        notes: "Verification quote before the price change.",
      }),
    });
    equals("quote fixture submitted", submittedQuote.status, 201);
    const quoteId = String(submittedQuote.body?.id ?? "");
    if (quoteId) createdQuoteIds.push(quoteId);
    equals("quote fixture starts SUBMITTED", submittedQuote.body?.status, "SUBMITTED");
    equals("quote fixture totalMinor", submittedQuote.body?.totalMinor, 16_200_000);
    const quoteReference = String(submittedQuote.body?.reference ?? "");

    const secondQuote = await call(baseUrl, demoJar, "/api/v1/quotes", {
      method: "POST",
      headers: { "Idempotency-Key": idKey("quote-decline") },
      body: JSON.stringify({ snapshotId, contact }),
    });
    equals("second quote fixture submitted", secondQuote.status, 201);
    const secondQuoteId = String(secondQuote.body?.id ?? "");
    if (secondQuoteId) createdQuoteIds.push(secondQuoteId);

    section("Creating a product validates input and writes an audit log");
    const invalidSlug = await call(baseUrl, adminJar, "/api/v1/admin/products", {
      method: "POST",
      body: JSON.stringify({
        name: "Bad slug product",
        slug: "Bad Slug",
        description: "A product",
        category: "desks",
        basePriceMinor: 1_000_000,
      }),
    });
    equals("uppercase slug is rejected", invalidSlug.status, 400);
    equals("uppercase slug code", errorCode(invalidSlug), "VALIDATION_ERROR");

    const negativePrice = await call(baseUrl, adminJar, "/api/v1/admin/products", {
      method: "POST",
      body: JSON.stringify({
        name: "Negative price product",
        slug: "negative-price-product",
        description: "A product",
        category: "desks",
        basePriceMinor: -1,
      }),
    });
    equals("negative base price is rejected", negativePrice.status, 400);
    equals("negative base price code", errorCode(negativePrice), "VALIDATION_ERROR");

    for (const badImage of ["https://evil.example/desk.png", "javascript:alert(1)"]) {
      const badImageReply = await call(baseUrl, adminJar, "/api/v1/admin/products", {
        method: "POST",
        body: JSON.stringify({
          name: "Bad image product",
          slug: "bad-image-product",
          description: "A product",
          category: "desks",
          basePriceMinor: 1_000_000,
          imageUrl: badImage,
        }),
      });
      equals(`image URL ${badImage.slice(0, 24)} is rejected`, badImageReply.status, 400);
      equals(
        `image URL code for ${badImage.slice(0, 24)}`,
        errorCode(badImageReply),
        "VALIDATION_ERROR",
      );
    }

    const emptyBody = await call(baseUrl, adminJar, "/api/v1/admin/products", {
      method: "POST",
      body: JSON.stringify({}),
    });
    equals("empty create body is rejected", emptyBody.status, 400);

    const newSlug = `verify-admin-product-${randomUUID().slice(0, 8)}`;
    const initialImage = "https://i.ibb.co/abc123/admin-verify.webp";
    const createProduct = await call(baseUrl, adminJar, "/api/v1/admin/products", {
      method: "POST",
      body: JSON.stringify({
        name: "Verification Sideboard",
        slug: newSlug,
        description: "Created by the admin verification script.",
        category: "storage",
        basePriceMinor: 5_000_000,
        imageUrl: initialImage,
      }),
    });
    equals("create product is 201", createProduct.status, 201);
    const productId = String(createProduct.body?.id ?? "");
    if (productId) createdProductIds.push(productId);
    check("created product has a uuid", productId.length === 36, productId);
    equals("created product slug", createProduct.body?.slug, newSlug);
    equals("created product starts DRAFT", createProduct.body?.status, "DRAFT");
    equals("created product base price", createProduct.body?.basePrice, {
      currency: "PKR",
      amountMinor: 5_000_000,
    });
    equals("created product image", createProduct.body?.imageUrl, initialImage);
    equals("created product option groups", createProduct.body?.optionGroups, []);
    equals(
      "created product has an active base_plus_options v1 rule",
      await prisma.priceRule.findMany({
        where: { productId },
        select: { ruleType: true, version: true, active: true },
      }),
      [{ ruleType: "base_plus_options", version: 1, active: true }],
    );

    const createAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "product.create", resourceId: productId },
      orderBy: { createdAt: "desc" },
    });
    check("product.create audit is stored", Boolean(createAudit));
    if (createAudit) {
      createdAuditIds.push(createAudit.id);
      equals("product.create audit actor is the admin", createAudit.actorId, adminUser.id);
      equals("product.create audit resource type", createAudit.resourceType, "Product");
      check(
        "product.create audit captures the slug and price",
        (createAudit.metadata as Row).slug === newSlug &&
          (createAudit.metadata as Row).basePriceMinor === 5_000_000,
        JSON.stringify(createAudit.metadata),
      );
    }

    const duplicateSlug = await call(baseUrl, adminJar, "/api/v1/admin/products", {
      method: "POST",
      body: JSON.stringify({
        name: "Duplicate slug",
        slug: newSlug,
        description: "Same slug as the previous product.",
        category: "storage",
        basePriceMinor: 1_000_000,
      }),
    });
    equals("duplicate slug is 409", duplicateSlug.status, 409);
    equals("duplicate slug code", errorCode(duplicateSlug), "CONFLICT");

    const draftPublic = await call(baseUrl, anonymousJar, `/api/v1/products/${newSlug}`);
    equals("draft product is not public", draftPublic.status, 404);

    section("Product update, price rule version, and lifecycle");
    const updateProduct = await call(baseUrl, adminJar, `/api/v1/admin/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: "Verification Sideboard II",
        description: "Updated by the admin verification script.",
        category: "cabinets",
        basePriceMinor: 6_000_000,
        imageUrl: "/fallback/verify-admin.svg",
      }),
    });
    equals("update product is 200", updateProduct.status, 200);
    equals("updated product name", updateProduct.body?.name, "Verification Sideboard II");
    equals("updated product category", updateProduct.body?.category, "cabinets");
    equals("updated product base price", updateProduct.body?.basePrice, {
      currency: "PKR",
      amountMinor: 6_000_000,
    });
    equals("updated product image", updateProduct.body?.imageUrl, "/fallback/verify-admin.svg");

    const newRules = await prisma.priceRule.findMany({
      where: { productId },
      orderBy: { version: "asc" },
      select: { version: true, active: true, ruleDefinition: true },
    });
    equals("price rule bumped to version 2", newRules.length, 1);
    equals("price rule version value", newRules[0]?.version, 2);
    equals(
      "price rule definition carries the new base price",
      sortedEntries(newRules[0]?.ruleDefinition),
      sortedEntries({
        basePriceMinor: 6_000_000,
        currency: "PKR",
        adjustmentSource: "Option.priceAdjustmentMinor",
      }),
    );

    const updateAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "product.update", resourceId: productId },
      orderBy: { createdAt: "desc" },
    });
    check("product.update audit is stored", Boolean(updateAudit));
    if (updateAudit) {
      createdAuditIds.push(updateAudit.id);
      const metadata = updateAudit.metadata as Row;
      const changes = metadata.changes as Row | undefined;
      equals(
        "product.update audit records the price change",
        sortedEntries(changes?.basePriceMinor),
        sortedEntries({ from: 5_000_000, to: 6_000_000 }),
      );
      equals(
        "product.update audit records the rule version",
        sortedEntries(metadata.priceRuleVersion),
        sortedEntries({ from: 1, to: 2 }),
      );
    }

    const noFields = await call(baseUrl, adminJar, `/api/v1/admin/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify({}),
    });
    equals("empty product update is rejected", noFields.status, 400);
    equals("empty product update code", errorCode(noFields), "VALIDATION_ERROR");

    const unknownProduct = await call(baseUrl, adminJar, `/api/v1/admin/products/${randomUUID()}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "Ghost product" }),
    });
    equals("unknown product update is 404", unknownProduct.status, 404);
    equals("unknown product update code", errorCode(unknownProduct), "NOT_FOUND");

    const malformedProductId = await call(baseUrl, adminJar, "/api/v1/admin/products/not-a-uuid", {
      method: "PATCH",
      body: JSON.stringify({ name: "Bad id product" }),
    });
    equals("malformed product id is 400", malformedProductId.status, 400);
    equals("malformed product id code", errorCode(malformedProductId), "VALIDATION_ERROR");

    const publishProduct = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/products/${productId}/publish`,
      { method: "POST" },
    );
    equals("publish product is 200", publishProduct.status, 200);
    equals("publish product status", publishProduct.body?.status, "PUBLISHED");
    const publishAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "product.publish", resourceId: productId },
      orderBy: { createdAt: "desc" },
    });
    check("product.publish audit is stored", Boolean(publishAudit));
    if (publishAudit) {
      createdAuditIds.push(publishAudit.id);
      equals(
        "product.publish audit is from DRAFT",
        (publishAudit.metadata as Row).fromStatus,
        "DRAFT",
      );
      equals("product.publish audit changed flag", (publishAudit.metadata as Row).changed, true);
      equals("product.publish audit actor", publishAudit.actorId, adminUser.id);
    }

    const publicAfterPublish = await call(baseUrl, anonymousJar, `/api/v1/products/${newSlug}`);
    equals("published product is public", publicAfterPublish.status, 200);
    equals("public product carries the new base price", publicAfterPublish.body?.basePrice, {
      currency: "PKR",
      amountMinor: 6_000_000,
    });
    equals(
      "public product carries the updated image",
      publicAfterPublish.body?.imageUrl,
      "/fallback/verify-admin.svg",
    );
    const publicListAfterPublish = await call(baseUrl, anonymousJar, "/api/v1/products?limit=100");
    check(
      "published product appears in the public catalogue",
      ((publicListAfterPublish.body?.data as Row[] | undefined) ?? []).some(
        (item) => item.slug === newSlug,
      ),
    );

    const publishAgain = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/products/${productId}/publish`,
      { method: "POST" },
    );
    equals("publishing again is idempotent 200", publishAgain.status, 200);
    equals("publishing again keeps PUBLISHED", publishAgain.body?.status, "PUBLISHED");
    const repeatPublishAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "product.publish", resourceId: productId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if (repeatPublishAudit) {
      createdAuditIds.push(repeatPublishAudit.id);
      equals(
        "repeat publish audit changed flag is false",
        (repeatPublishAudit.metadata as Row).changed,
        false,
      );
    } else {
      fail("repeat publish audit is stored", "no audit row found");
    }

    const unpublish = await call(baseUrl, adminJar, `/api/v1/admin/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "DRAFT" }),
    });
    equals("unpublish is 200", unpublish.status, 200);
    equals("unpublish status", unpublish.body?.status, "DRAFT");
    equals(
      "unpublish writes product.unpublish audit",
      (
        await prisma.auditLog.findFirst({
          where: { workspaceId: workspace.id, action: "product.unpublish", resourceId: productId },
        })
      )?.action,
      "product.unpublish",
    );
    equals(
      "unpublished product is no longer public",
      (await call(baseUrl, anonymousJar, `/api/v1/products/${newSlug}`)).status,
      404,
    );

    const republish = await call(baseUrl, adminJar, `/api/v1/admin/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "PUBLISHED" }),
    });
    equals("PATCH status PUBLISHED republishes", republish.status, 200);
    equals("republished status", republish.body?.status, "PUBLISHED");

    const archive = await call(baseUrl, adminJar, `/api/v1/admin/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "ARCHIVED" }),
    });
    equals("archive is 200", archive.status, 200);
    equals("archive status", archive.body?.status, "ARCHIVED");
    equals(
      "archive writes product.archive audit",
      (
        await prisma.auditLog.findFirst({
          where: { workspaceId: workspace.id, action: "product.archive", resourceId: productId },
        })
      )?.action,
      "product.archive",
    );
    equals(
      "archived product is not public",
      (await call(baseUrl, anonymousJar, `/api/v1/products/${newSlug}`)).status,
      404,
    );
    const listAfterArchive = await call(baseUrl, anonymousJar, "/api/v1/products?limit=100");
    check(
      "archived product is absent from the public catalogue",
      !((listAfterArchive.body?.data as Row[] | undefined) ?? []).some(
        (item) => item.slug === newSlug,
      ),
    );

    const unknownPublish = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/products/${randomUUID()}/publish`,
      { method: "POST" },
    );
    equals("publishing an unknown product is 404", unknownPublish.status, 404);

    section("Option groups and option price adjustments");
    const createGroup = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/products/${productId}/option-groups`,
      {
        method: "POST",
        body: JSON.stringify({ key: "finish", label: "Finish", required: true }),
      },
    );
    equals("create option group is 201", createGroup.status, 201);
    const groupId = String(createGroup.body?.id ?? "");
    equals("group key", createGroup.body?.key, "finish");
    equals("group starts with no options", createGroup.body?.options, []);
    equals("first group sort order is 0", createGroup.body?.sortOrder, 0);
    equals(
      "option_group.create audit is stored",
      (
        await prisma.auditLog.findFirst({
          where: { workspaceId: workspace.id, action: "option_group.create", resourceId: groupId },
        })
      )?.resourceId,
      groupId,
    );

    const duplicateGroup = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/products/${productId}/option-groups`,
      {
        method: "POST",
        body: JSON.stringify({ key: "finish", label: "Finish again" }),
      },
    );
    equals("duplicate group key is 409", duplicateGroup.status, 409);
    equals("duplicate group key code", errorCode(duplicateGroup), "CONFLICT");

    const secondGroup = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/products/${productId}/option-groups`,
      {
        method: "POST",
        body: JSON.stringify({ key: "storage", label: "Storage", required: false }),
      },
    );
    equals("second group created", secondGroup.status, 201);
    equals("second group sort order is 1", secondGroup.body?.sortOrder, 1);
    equals("second group required flag", secondGroup.body?.required, false);

    const updateGroup = await call(baseUrl, adminJar, `/api/v1/admin/option-groups/${groupId}`, {
      method: "PATCH",
      body: JSON.stringify({ label: "Wood finish", required: true }),
    });
    equals("update group is 200", updateGroup.status, 200);
    equals("updated group label", updateGroup.body?.label, "Wood finish");
    const groupAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "option_group.update", resourceId: groupId },
    });
    check("option_group.update audit is stored", Boolean(groupAudit));
    if (groupAudit) {
      equals(
        "option_group.update audit records the label change",
        sortedEntries(((groupAudit.metadata as Row).changes as Row)?.label),
        sortedEntries({ from: "Finish", to: "Wood finish" }),
      );
    }

    const emptyGroupUpdate = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/option-groups/${groupId}`,
      { method: "PATCH", body: JSON.stringify({}) },
    );
    equals("empty group update is rejected", emptyGroupUpdate.status, 400);

    const createOak = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/option-groups/${groupId}/options`,
      {
        method: "POST",
        body: JSON.stringify({ key: "oak", label: "Oak", priceAdjustmentMinor: 1_000_000 }),
      },
    );
    equals("create option is 201", createOak.status, 201);
    const oakId = String(createOak.body?.id ?? "");
    equals("option price adjustment is integer paisa", createOak.body?.priceAdjustment, {
      currency: "PKR",
      amountMinor: 1_000_000,
    });
    equals("option starts active", createOak.body?.active, true);
    equals(
      "option.create audit is stored",
      (
        await prisma.auditLog.findFirst({
          where: { workspaceId: workspace.id, action: "option.create", resourceId: oakId },
        })
      )?.resourceId,
      oakId,
    );

    const duplicateOption = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/option-groups/${groupId}/options`,
      {
        method: "POST",
        body: JSON.stringify({ key: "oak", label: "Oak again", priceAdjustmentMinor: 0 }),
      },
    );
    equals("duplicate option key is 409", duplicateOption.status, 409);
    equals("duplicate option key code", errorCode(duplicateOption), "CONFLICT");

    const createWalnut = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/option-groups/${groupId}/options`,
      {
        method: "POST",
        body: JSON.stringify({ key: "walnut", label: "Walnut", priceAdjustmentMinor: 2_000_000 }),
      },
    );
    equals("second option is 201", createWalnut.status, 201);
    const productWalnutId = String(createWalnut.body?.id ?? "");

    const badOption = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/option-groups/${groupId}/options`,
      {
        method: "POST",
        body: JSON.stringify({ key: "Bad Key", label: "Bad", priceAdjustmentMinor: 1.5 }),
      },
    );
    equals("malformed option is rejected", badOption.status, 400);
    equals("malformed option code", errorCode(badOption), "VALIDATION_ERROR");

    const updateOption = await call(baseUrl, adminJar, `/api/v1/admin/options/${productWalnutId}`, {
      method: "PATCH",
      body: JSON.stringify({ label: "Rich walnut", priceAdjustmentMinor: 2_500_000 }),
    });
    equals("update option is 200", updateOption.status, 200);
    equals("updated option label", updateOption.body?.label, "Rich walnut");
    equals("updated option adjustment", updateOption.body?.priceAdjustment, {
      currency: "PKR",
      amountMinor: 2_500_000,
    });
    const optionAuditCountAfterUpdate = await prisma.auditLog.count({
      where: { workspaceId: workspace.id, action: "option.update", resourceId: productWalnutId },
    });
    const optionUpdateAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "option.update", resourceId: productWalnutId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    check("option.update audit is stored", Boolean(optionUpdateAudit));
    if (optionUpdateAudit) {
      const changes = (optionUpdateAudit.metadata as Row).changes as Row | undefined;
      equals(
        "option.update audit records the adjustment change",
        sortedEntries(changes?.priceAdjustmentMinor),
        sortedEntries({ from: 2_000_000, to: 2_500_000 }),
      );
      equals("option.update audit actor", optionUpdateAudit.actorId, adminUser.id);
    }

    const negativeAdjustment = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/options/${productWalnutId}`,
      { method: "PATCH", body: JSON.stringify({ priceAdjustmentMinor: -7_000_000 }) },
    );
    equals("adjustment that can drive the total negative is 400", negativeAdjustment.status, 400);
    equals("negative worst case code", errorCode(negativeAdjustment), "VALIDATION_ERROR");
    equals(
      "rejected adjustment leaves the option unchanged",
      (
        await prisma.option.findUnique({
          where: { id: productWalnutId },
          select: { priceAdjustmentMinor: true },
        })
      )?.priceAdjustmentMinor,
      2_500_000,
    );
    equals(
      "rejected adjustment writes no option.update audit",
      await prisma.auditLog.count({
        where: { workspaceId: workspace.id, action: "option.update", resourceId: productWalnutId },
      }),
      optionAuditCountAfterUpdate,
    );

    const negativeButSafe = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/option-groups/${groupId}/options`,
      {
        method: "POST",
        body: JSON.stringify({
          key: "sheesham",
          label: "Sheesham",
          priceAdjustmentMinor: -1_000_000,
        }),
      },
    );
    equals("negative adjustment within the base price is allowed", negativeButSafe.status, 201);
    equals("negative adjustment is stored as signed paisa", negativeButSafe.body?.priceAdjustment, {
      currency: "PKR",
      amountMinor: -1_000_000,
    });

    const deactivate = await call(baseUrl, adminJar, `/api/v1/admin/options/${oakId}`, {
      method: "PATCH",
      body: JSON.stringify({ active: false }),
    });
    equals("deactivating an option is 200", deactivate.status, 200);
    equals("deactivated option active flag", deactivate.body?.active, false);

    const unknownGroupOption = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/option-groups/${randomUUID()}/options`,
      {
        method: "POST",
        body: JSON.stringify({ key: "ghost", label: "Ghost", priceAdjustmentMinor: 0 }),
      },
    );
    equals("adding an option to an unknown group is 404", unknownGroupOption.status, 404);
    const unknownOption = await call(baseUrl, adminJar, `/api/v1/admin/options/${randomUUID()}`, {
      method: "PATCH",
      body: JSON.stringify({ label: "Ghost" }),
    });
    equals("updating an unknown option is 404", unknownOption.status, 404);
    const unknownGroup = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/option-groups/${randomUUID()}`,
      { method: "PATCH", body: JSON.stringify({ label: "Ghost" }) },
    );
    equals("updating an unknown group is 404", unknownGroup.status, 404);

    section("Repricing the seeded desk changes estimates, not frozen snapshots");
    const beforeEstimate = await call(baseUrl, demoJar, "/api/v1/pricing/estimate", {
      method: "POST",
      body: JSON.stringify(designBody(canonical)),
    });
    equals("baseline estimate is 200", beforeEstimate.status, 200);
    equals("baseline estimate total", beforeEstimate.body?.totalMinor, 16_200_000);
    equals("baseline estimate rule version", beforeEstimate.body?.priceRuleVersion, 1);

    const changeDeskPrice = await call(baseUrl, adminJar, `/api/v1/admin/products/${desk.id}`, {
      method: "PATCH",
      body: JSON.stringify({ basePriceMinor: 13_500_000 }),
    });
    equals("admin changes the desk base price", changeDeskPrice.status, 200);
    equals("desk base price response", changeDeskPrice.body?.basePrice, {
      currency: "PKR",
      amountMinor: 13_500_000,
    });
    const deskRuleAfter = await prisma.priceRule.findFirst({
      where: { productId: desk.id, active: true, ruleType: "base_plus_options" },
      orderBy: { version: "desc" },
      select: { id: true, version: true, ruleDefinition: true },
    });
    equals("desk price rule version bumped", deskRuleAfter?.version, 2);
    equals(
      "desk price rule definition updated",
      sortedEntries(deskRuleAfter?.ruleDefinition),
      sortedEntries({
        basePriceMinor: 13_500_000,
        currency: "PKR",
        adjustmentSource: "Option.priceAdjustmentMinor",
      }),
    );
    const deskAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "product.update", resourceId: desk.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    check("desk price audit is stored", Boolean(deskAudit));
    if (deskAudit) {
      equals("desk price audit actor", deskAudit.actorId, adminUser.id);
      equals(
        "desk price audit price change",
        sortedEntries(((deskAudit.metadata as Row).changes as Row)?.basePriceMinor),
        sortedEntries({ from: 12_000_000, to: 13_500_000 }),
      );
    }

    const publicDesk = await call(baseUrl, anonymousJar, "/api/v1/products/executive-desk");
    equals("public desk reflects the new base price", publicDesk.body?.basePrice, {
      currency: "PKR",
      amountMinor: 13_500_000,
    });

    const repricedEstimate = await call(baseUrl, demoJar, "/api/v1/pricing/estimate", {
      method: "POST",
      body: JSON.stringify(designBody(canonical)),
    });
    equals("repriced estimate is 200", repricedEstimate.status, 200);
    equals(
      "repriced estimate total is 13.5m + 1.8m + 2.4m",
      repricedEstimate.body?.totalMinor,
      17_700_000,
    );
    equals("repriced estimate reports rule version 2", repricedEstimate.body?.priceRuleVersion, 2);

    const changeDeskOption = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/options/${walnutOption.id}`,
      { method: "PATCH", body: JSON.stringify({ priceAdjustmentMinor: 2_000_000 }) },
    );
    equals("admin changes the walnut option adjustment", changeDeskOption.status, 200);
    equals("walnut option response adjustment", changeDeskOption.body?.priceAdjustment, {
      currency: "PKR",
      amountMinor: 2_000_000,
    });
    const optionRepricedEstimate = await call(baseUrl, demoJar, "/api/v1/pricing/estimate", {
      method: "POST",
      body: JSON.stringify(designBody(canonical)),
    });
    equals(
      "estimate after the option change is 13.5m + 2.0m + 2.4m",
      optionRepricedEstimate.body?.totalMinor,
      17_900_000,
    );
    const walnutAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "option.update", resourceId: walnutOption.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    check("walnut option audit is stored", Boolean(walnutAudit));
    if (walnutAudit) {
      equals(
        "walnut option audit records the old and new adjustment",
        sortedEntries(((walnutAudit.metadata as Row).changes as Row)?.priceAdjustmentMinor),
        sortedEntries({ from: 1_800_000, to: 2_000_000 }),
      );
    }

    const frozenQuote = await call(baseUrl, demoJar, `/api/v1/me/quotes/${quoteId}`);
    equals("customer quote still opens", frozenQuote.status, 200);
    equals("quote keeps its frozen pre-change total", frozenQuote.body?.totalMinor, 16_200_000);
    equals("quote keeps its frozen pre-change estimate", frozenQuote.body?.price, {
      currency: "PKR",
      basePriceMinor: 12_000_000,
      adjustments: [
        { label: "Wood finish: Walnut", amountMinor: 1_800_000 },
        { label: "Storage: Seven drawers", amountMinor: 2_400_000 },
      ],
      totalMinor: 16_200_000,
      priceRuleVersion: 1,
    });

    section("Admin quote queue and detail (FR-ADMIN-05)");
    const adminQuotes = await call(baseUrl, adminJar, "/api/v1/admin/quotes");
    equals("admin quote list is 200", adminQuotes.status, 200);
    const queue = (adminQuotes.body?.data as Row[] | undefined) ?? [];
    const queued = queue.find((quote) => quote.id === quoteId);
    check("fresh quote is in the admin queue", Boolean(queued));
    equals("admin queue reference", queued?.reference, quoteReference);
    equals("admin queue status", queued?.status, "SUBMITTED");
    equals("admin queue total is the frozen total", queued?.totalMinor, 16_200_000);
    equals("admin queue currency", queued?.currency, "PKR");
    equals("admin queue customer name", queued?.customerName, "Ayesha Khan");
    equals("admin queue customer email", queued?.customerEmail, "demo@furnigrid.pk");
    check(
      "admin queue includes seeded references",
      queue.some((quote) => quote.reference === "FG-2026-0001") &&
        queue.some((quote) => quote.reference === "FG-2026-0002"),
      JSON.stringify(queue.map((quote) => quote.reference)),
    );
    check(
      "admin queue summaries carry no contact payload",
      queued ? !("contact" in queued) && !("notes" in queued) : false,
    );

    const filteredSubmitted = await call(
      baseUrl,
      adminJar,
      "/api/v1/admin/quotes?status=SUBMITTED",
    );
    equals("status filter is 200", filteredSubmitted.status, 200);
    const submittedRows = (filteredSubmitted.body?.data as Row[] | undefined) ?? [];
    check(
      "status filter returns only SUBMITTED rows including the fresh quote",
      submittedRows.length > 0 &&
        submittedRows.every((quote) => quote.status === "SUBMITTED") &&
        submittedRows.some((quote) => quote.id === quoteId),
      JSON.stringify(submittedRows.map((quote) => [quote.reference, quote.status])),
    );
    const filteredClosed = await call(baseUrl, adminJar, "/api/v1/admin/quotes?status=CLOSED");
    equals("empty status filter is 200", filteredClosed.status, 200);
    check(
      "CLOSED filter excludes the fresh quote",
      !((filteredClosed.body?.data as Row[] | undefined) ?? []).some(
        (quote) => quote.id === quoteId,
      ),
    );
    const invalidFilter = await call(baseUrl, adminJar, "/api/v1/admin/quotes?status=NOPE");
    equals("invalid status filter is 400", invalidFilter.status, 400);
    equals("invalid status filter code", errorCode(invalidFilter), "VALIDATION_ERROR");
    const overLimit = await call(baseUrl, adminJar, "/api/v1/admin/quotes?limit=101");
    equals("limit over the cap is 400", overLimit.status, 400);

    const firstPage = await call(baseUrl, adminJar, "/api/v1/admin/quotes?limit=1");
    equals("limit 1 page is 200", firstPage.status, 200);
    equals(
      "limit 1 page has one row",
      ((firstPage.body?.data as Row[] | undefined) ?? []).length,
      1,
    );
    const cursor = firstPage.body?.nextCursor;
    check("admin queue returns a cursor", typeof cursor === "string" && cursor.length > 0);
    check(
      "admin cursor is opaque",
      String(cursor) !== String((firstPage.body?.data as Row[] | undefined)?.[0]?.id),
      String(cursor),
    );
    const secondPage = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes?limit=1&cursor=${encodeURIComponent(String(cursor))}`,
    );
    equals("cursor page is 200", secondPage.status, 200);
    const firstId = (firstPage.body?.data as Row[] | undefined)?.[0]?.id;
    const secondId = (secondPage.body?.data as Row[] | undefined)?.[0]?.id;
    check(
      "cursor pagination does not overlap",
      firstId !== secondId,
      `${String(firstId)} vs ${String(secondId)}`,
    );
    const badCursor = await call(baseUrl, adminJar, "/api/v1/admin/quotes?cursor=nope");
    equals("malformed admin cursor is 400", badCursor.status, 400);
    equals("malformed admin cursor code", errorCode(badCursor), "VALIDATION_ERROR");
    const foreignCursor = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes?cursor=${Buffer.from(randomUUID()).toString("base64url")}`,
    );
    equals("unknown admin cursor is 400", foreignCursor.status, 400);
    const crossFilterCursor = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes?status=CLOSED&cursor=${encodeURIComponent(String(cursor))}`,
    );
    equals("cursor from another filter is 400", crossFilterCursor.status, 400);

    const adminDetail = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}`);
    equals("admin quote detail is 200", adminDetail.status, 200);
    equals("admin detail reference", adminDetail.body?.reference, quoteReference);
    equals("admin detail customer", adminDetail.body?.customerName, "Ayesha Khan");
    equals("admin detail customer email", adminDetail.body?.customerEmail, "demo@furnigrid.pk");
    equals(
      "admin detail keeps the contact copy",
      sortedEntries(adminDetail.body?.contact),
      sortedEntries(contact),
    );
    equals(
      "admin detail keeps the notes",
      adminDetail.body?.notes,
      "Verification quote before the price change.",
    );
    equals(
      "admin detail frozen price total",
      (adminDetail.body?.price as Row | undefined)?.totalMinor,
      16_200_000,
    );
    const detailHistory = (adminDetail.body?.statusHistory as Row[] | undefined) ?? [];
    equals("admin detail starts with one history event", detailHistory.length, 1);
    equals("admin detail first event is SUBMITTED", detailHistory[0]?.toStatus, "SUBMITTED");

    const unknownQuoteDetail = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes/${randomUUID()}`,
    );
    equals("unknown quote detail is 404", unknownQuoteDetail.status, 404);
    equals("unknown quote detail code", errorCode(unknownQuoteDetail), "NOT_FOUND");
    const malformedQuoteId = await call(baseUrl, adminJar, "/api/v1/admin/quotes/not-a-uuid");
    equals("malformed admin quote id is 400", malformedQuoteId.status, 400);
    equals("malformed admin quote id code", errorCode(malformedQuoteId), "VALIDATION_ERROR");

    section("Status transitions reject invalid moves with 409 (FR-QUOTE-06)");
    const auditBeforeInvalid = await prisma.auditLog.count({
      where: { workspaceId: workspace.id, action: "quote.status_change", resourceId: quoteId },
    });
    for (const next of ["QUOTED", "ACCEPTED", "DECLINED", "SUBMITTED"]) {
      const invalid = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: next, note: "Should not apply." }),
      });
      equals(`SUBMITTED -> ${next} is 409`, invalid.status, 409);
      equals(`SUBMITTED -> ${next} code`, errorCode(invalid), "CONFLICT");
      check(
        `SUBMITTED -> ${next} message explains the rule`,
        typeof (invalid.body?.error as Row | undefined)?.message === "string" &&
          String((invalid.body?.error as Row).message).includes("cannot move"),
        invalid.rawBody,
      );
    }
    equals(
      "invalid moves leave the status untouched",
      (await prisma.quoteRequest.findUnique({ where: { id: quoteId }, select: { status: true } }))
        ?.status,
      "SUBMITTED",
    );
    equals(
      "invalid moves add no history rows",
      await prisma.quoteStatusHistory.count({ where: { quoteRequestId: quoteId } }),
      1,
    );
    equals(
      "invalid moves write no audit rows",
      await prisma.auditLog.count({
        where: { workspaceId: workspace.id, action: "quote.status_change", resourceId: quoteId },
      }),
      auditBeforeInvalid,
    );

    const badStatusBody = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "BOGUS" }),
    });
    equals("unknown target status is 400", badStatusBody.status, 400);
    equals("unknown target status code", errorCode(badStatusBody), "VALIDATION_ERROR");
    const missingStatus = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ note: "No status supplied." }),
    });
    equals("missing target status is 400", missingStatus.status, 400);
    const longNote = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "UNDER_REVIEW", note: "x".repeat(501) }),
    });
    equals("over-long transition note is 400", longNote.status, 400);
    const unknownQuoteStatus = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes/${randomUUID()}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "UNDER_REVIEW" }) },
    );
    equals("changing an unknown quote is 404", unknownQuoteStatus.status, 404);

    section("Valid transitions record history and audit in the same transaction");
    const toReview = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "UNDER_REVIEW", note: "  Checking stock.  " }),
    });
    equals("SUBMITTED -> UNDER_REVIEW is 200", toReview.status, 200);
    equals("quote status after review move", toReview.body?.status, "UNDER_REVIEW");
    const reviewHistory = (toReview.body?.statusHistory as Row[] | undefined) ?? [];
    equals("history now has two events", reviewHistory.length, 2);
    equals("new event from status", reviewHistory[1]?.fromStatus, "SUBMITTED");
    equals("new event to status", reviewHistory[1]?.toStatus, "UNDER_REVIEW");
    equals("new event note is trimmed", reviewHistory[1]?.note, "Checking stock.");
    check("new event has a timestamp", typeof reviewHistory[1]?.createdAt === "string");
    check(
      "admin history exposes no actor id",
      reviewHistory.every((event) => !("actorId" in event)),
      JSON.stringify(reviewHistory),
    );
    const storedReviewEvent = await prisma.quoteStatusHistory.findFirst({
      where: { quoteRequestId: quoteId, toStatus: "UNDER_REVIEW" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { actorId: true, fromStatus: true, toStatus: true, note: true },
    });
    equals("history actor is the admin", storedReviewEvent?.actorId, adminUser.id);
    equals(
      "stored transition",
      {
        actorId: storedReviewEvent?.actorId ?? null,
        fromStatus: storedReviewEvent?.fromStatus ?? null,
        toStatus: storedReviewEvent?.toStatus ?? null,
        note: storedReviewEvent?.note ?? null,
      },
      {
        actorId: adminUser.id,
        fromStatus: "SUBMITTED",
        toStatus: "UNDER_REVIEW",
        note: "Checking stock.",
      },
    );
    const reviewAudit = await prisma.auditLog.findFirst({
      where: { workspaceId: workspace.id, action: "quote.status_change", resourceId: quoteId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    check("status change audit is stored", Boolean(reviewAudit));
    if (reviewAudit) {
      equals("status change audit actor", reviewAudit.actorId, adminUser.id);
      equals("status change audit resource type", reviewAudit.resourceType, "QuoteRequest");
      equals(
        "status change audit metadata",
        sortedEntries(reviewAudit.metadata),
        sortedEntries({
          reference: quoteReference,
          fromStatus: "SUBMITTED",
          toStatus: "UNDER_REVIEW",
          note: "Checking stock.",
        }),
      );
    }

    const customerAfterReview = await call(baseUrl, demoJar, `/api/v1/me/quotes/${quoteId}`);
    equals("customer sees the new status", customerAfterReview.body?.status, "UNDER_REVIEW");
    const customerHistory = (customerAfterReview.body?.statusHistory as Row[] | undefined) ?? [];
    equals("customer sees the new history event", customerHistory.length, 2);
    equals("customer history event note", customerHistory[1]?.note, "Checking stock.");
    check(
      "customer history still exposes no actor id",
      customerHistory.every((event) => !("actorId" in event)),
    );

    const toQuoted = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "QUOTED", note: "Quotation PKR 162,000." }),
    });
    equals("UNDER_REVIEW -> QUOTED is 200", toQuoted.status, 200);
    equals("quote status after quoted move", toQuoted.body?.status, "QUOTED");
    equals(
      "history now has three events",
      ((toQuoted.body?.statusHistory as Row[] | undefined) ?? []).length,
      3,
    );

    const quotedBack = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "UNDER_REVIEW" }),
    });
    equals("QUOTED -> UNDER_REVIEW is 409", quotedBack.status, 409);
    equals("QUOTED -> UNDER_REVIEW code", errorCode(quotedBack), "CONFLICT");
    const quotedReset = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "SUBMITTED" }),
    });
    equals("QUOTED -> SUBMITTED is 409", quotedReset.status, 409);

    const toAccepted = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "ACCEPTED", note: "" }),
    });
    equals("QUOTED -> ACCEPTED is 200", toAccepted.status, 200);
    equals("quote status after accepted move", toAccepted.body?.status, "ACCEPTED");
    const acceptedHistory = (toAccepted.body?.statusHistory as Row[] | undefined) ?? [];
    equals("blank note is stored as null", acceptedHistory.at(-1)?.note, null);

    const acceptedDecline = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes/${quoteId}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "DECLINED" }) },
    );
    equals("ACCEPTED -> DECLINED is 409", acceptedDecline.status, 409);
    equals("ACCEPTED -> DECLINED code", errorCode(acceptedDecline), "CONFLICT");

    const toClosed = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "CLOSED", note: "Order handed to production." }),
    });
    equals("ACCEPTED -> CLOSED is 200", toClosed.status, 200);
    equals("quote status after closed move", toClosed.body?.status, "CLOSED");
    equals(
      "final history has five events",
      ((toClosed.body?.statusHistory as Row[] | undefined) ?? []).length,
      5,
    );

    for (const terminalNext of [
      "SUBMITTED",
      "UNDER_REVIEW",
      "QUOTED",
      "ACCEPTED",
      "DECLINED",
      "CLOSED",
    ]) {
      const terminal = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${quoteId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: terminalNext }),
      });
      equals(`CLOSED -> ${terminalNext} is 409`, terminal.status, 409);
      equals(`CLOSED -> ${terminalNext} code`, errorCode(terminal), "CONFLICT");
    }

    const closedAuditCount = await prisma.auditLog.count({
      where: { workspaceId: workspace.id, action: "quote.status_change", resourceId: quoteId },
    });
    equals("one audit row per successful transition", closedAuditCount, 4);
    equals(
      "one history row per successful transition plus submission",
      await prisma.quoteStatusHistory.count({ where: { quoteRequestId: quoteId } }),
      5,
    );

    section("Declined quotes follow their own path");
    const declineReview = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes/${secondQuoteId}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "UNDER_REVIEW" }) },
    );
    equals("second quote -> UNDER_REVIEW", declineReview.status, 200);
    const declined = await call(baseUrl, adminJar, `/api/v1/admin/quotes/${secondQuoteId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "DECLINED", note: "Not available in this finish." }),
    });
    equals("UNDER_REVIEW -> DECLINED is 200", declined.status, 200);
    equals("second quote status", declined.body?.status, "DECLINED");
    const declineReopen = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes/${secondQuoteId}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "QUOTED" }) },
    );
    equals("DECLINED -> QUOTED is 409", declineReopen.status, 409);
    const declineClose = await call(
      baseUrl,
      adminJar,
      `/api/v1/admin/quotes/${secondQuoteId}/status`,
      { method: "PATCH", body: JSON.stringify({ status: "CLOSED" }) },
    );
    equals("DECLINED -> CLOSED is 200", declineClose.status, 200);
    equals("second quote final status", declineClose.body?.status, "CLOSED");

    section("Queue reflects the new statuses");
    const quotedFilter = await call(baseUrl, adminJar, "/api/v1/admin/quotes?status=CLOSED");
    const closedRows = (quotedFilter.body?.data as Row[] | undefined) ?? [];
    check(
      "CLOSED filter now includes both verified quotes",
      closedRows.some((quote) => quote.id === quoteId) &&
        closedRows.some((quote) => quote.id === secondQuoteId),
    );
    const afterOverview = await call(baseUrl, adminJar, "/api/v1/admin/overview");
    equals(
      "overview open quotes dropped after closing both fixtures",
      afterOverview.body?.openQuoteRequests,
      overview.body?.openQuoteRequests,
    );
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
    if (createdProductIds.length > 0) {
      await prisma.product
        .deleteMany({ where: { id: { in: createdProductIds } } })
        .catch(() => undefined);
    }

    // Restore the seeded desk exactly (price, rule version/definition, option adjustments).
    try {
      await prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id: desk.id },
          data: {
            name: originalDesk.name,
            description: originalDesk.description,
            category: originalDesk.category,
            basePriceMinor: originalDesk.basePriceMinor,
            status: originalDesk.status,
          },
        });
        await tx.priceRule.deleteMany({
          where: {
            productId: desk.id,
            id: { notIn: originalDesk.priceRules.map((rule) => rule.id) },
          },
        });
        for (const rule of originalDesk.priceRules) {
          await tx.priceRule.update({
            where: { id: rule.id },
            data: {
              version: rule.version,
              active: rule.active,
              ruleDefinition: rule.ruleDefinition as Prisma.InputJsonValue,
            },
          });
        }
        for (const option of originalDesk.options) {
          await tx.option.update({
            where: { id: option.id },
            data: {
              label: option.label,
              priceAdjustmentMinor: option.priceAdjustmentMinor,
              active: option.active,
              sortOrder: option.sortOrder,
            },
          });
        }
      });
    } catch (error) {
      fail("restore seeded desk", error instanceof Error ? error.message : String(error));
    }

    // Remove every audit entry written by this run (default timestamp is now()).
    await prisma.auditLog
      .deleteMany({
        where: {
          workspaceId: workspace.id,
          createdAt: { gte: startedAt },
        },
      })
      .catch(() => undefined);

    // Sanity-check the restore after cleanup.
    const restoredDesk = await prisma.product.findUnique({
      where: { id: desk.id },
      select: {
        basePriceMinor: true,
        status: true,
        priceRules: { orderBy: { version: "asc" }, select: { version: true, active: true } },
        optionGroups: {
          select: {
            options: {
              where: { key: "walnut" },
              select: { priceAdjustmentMinor: true },
            },
          },
        },
      },
    });
    equals("cleanup restores the desk base price", restoredDesk?.basePriceMinor, 12_000_000);
    equals("cleanup restores the desk status", restoredDesk?.status, originalDesk.status);
    equals(
      "cleanup restores the desk price rule version",
      restoredDesk?.priceRules.map((rule) => ({ version: rule.version, active: rule.active })),
      originalDesk.priceRules.map((rule) => ({ version: rule.version, active: rule.active })),
    );
    equals(
      "cleanup restores the desk walnut adjustment",
      restoredDesk?.optionGroups.flatMap((group) => group.options)[0]?.priceAdjustmentMinor,
      1_800_000,
    );
    check(
      "cleanup removes created audit rows",
      createdAuditIds.length > 0 &&
        (await prisma.auditLog.count({
          where: { id: { in: createdAuditIds } },
        })) === 0,
    );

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
  console.error("verify-admin crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
