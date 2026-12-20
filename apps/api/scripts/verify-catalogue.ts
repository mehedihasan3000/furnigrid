/**
 * Public catalogue verification for Day 4.
 *
 * Run: pnpm catalogue:verify
 * Through the Next.js proxy: pnpm catalogue:verify --base-url http://localhost:3000
 *
 * Boots the real Express app on an ephemeral port unless `--base-url` is
 * supplied, then checks the `/api/v1/products` contract: published-only,
 * stable ordering, category filter, cursor pagination, PKR integers,
 * validation errors, and cache headers. It creates and deletes its own DRAFT
 * and ARCHIVED rows, so the seeded catalogue is never mutated.
 */

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { disconnectPrisma, getPrisma } from "@furnigrid/database";
import { formatPkr, productDetailSchema, productSummarySchema } from "@furnigrid/contracts";

import { createApp } from "../src/app.js";

type Row = Record<string, unknown>;

const failures: string[] = [];
let passes = 0;

function pass(label: string) {
  passes += 1;
  console.log(`  ok   ${label}`);
}

function fail(label: string, detail: string) {
  failures.push(`${label} — ${detail}`);
  console.log(`  FAIL ${label} — ${detail}`);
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

async function get(baseUrl: string, path: string): Promise<Reply> {
  const response = await fetch(new URL(path, baseUrl), {
    headers: { accept: "application/json", "user-agent": "FurniGrid-CatalogueVerify/1.0" },
    redirect: "manual",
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

function errorCode(reply: Reply): unknown {
  return (reply.body?.error as Row | undefined)?.code;
}

function dataOf(reply: Reply): Row[] {
  return (reply.body?.data as Row[] | undefined) ?? [];
}

function slugs(reply: Reply): unknown[] {
  return dataOf(reply).map((item) => item.slug);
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
    console.error("verify-catalogue: the demo workspace is not seeded. Run pnpm db:seed.");
    process.exit(1);
  }

  const suffix = randomUUID().slice(0, 8);
  const draftSlug = `verify-draft-${suffix}`;
  const archivedSlug = `verify-archived-${suffix}`;

  try {
    section("Reachability");
    const health = await get(baseUrl, "/api/v1/health");
    equals("health is 200", health.status, 200);
    check("database is up", health.body?.db === "up", String(health.body?.db));

    section("List published products");
    const list = await get(baseUrl, "/api/v1/products");
    equals("list status", list.status, 200);

    const parsed = productSummarySchema.array().safeParse(list.body?.data);
    check("response validates against the shared contract", parsed.success);
    if (!parsed.success) {
      fail("contract detail", parsed.error.issues.map((issue) => issue.message).join("; "));
    }

    equals(
      "seeded product count",
      dataOf(list).length,
      Math.min(
        await prisma.product.count({ where: { workspaceId: workspace.id, status: "PUBLISHED" } }),
        20,
      ),
    );
    const allSlugs = slugs(list);
    check("catalogue lists the seeded pieces", allSlugs.length >= 3);
    check("catalogue includes the Executive Desk", allSlugs.includes("executive-desk"));
    check("catalogue includes the Lahore Lounge Chair", allSlugs.includes("lahore-lounge-chair"));
    check("default page respects the page limit", dataOf(list).length <= 20);
    check(
      "cache header allows a short shared cache",
      (list.headers.get("cache-control") ?? "").includes("max-age=60"),
      String(list.headers.get("cache-control")),
    );

    for (const item of parsed.success ? parsed.data : []) {
      check(`${item.slug} price is integer paisa`, Number.isInteger(item.basePrice.amountMinor));
      check(`${item.slug} is priced in PKR`, item.basePrice.currency === "PKR");
      check(
        `${item.slug} has an image`,
        typeof item.imageUrl === "string" && item.imageUrl.length > 0,
      );
    }

    const desk = dataOf(list).find((item) => item.slug === "executive-desk") as
      { basePrice: { amountMinor: number }; category: string } | undefined;
    equals("desk base price", desk?.basePrice.amountMinor, 12_000_000);
    equals(
      "desk price renders in PKR",
      formatPkr(desk?.basePrice.amountMinor ?? 0).replace(/\u00a0/g, " "),
      "PKR 120,000",
    );
    equals("desk category", desk?.category, "desks");

    check("no workspace internals leak", !list.rawBody.includes("workspaceId"));
    check("no draft status leaks", !list.rawBody.includes('"status"'));

    section("Category filter");
    const desks = await get(baseUrl, "/api/v1/products?category=desks");
    check("desks filter includes the desk", slugs(desks).includes("executive-desk"));
    const chairs = await get(baseUrl, "/api/v1/products?category=chairs");
    check("chairs filter includes the lounge chair", slugs(chairs).includes("lahore-lounge-chair"));
    const unknownCategory = await get(baseUrl, "/api/v1/products?category=not-a-real-category");
    equals("category with no published pieces", dataOf(unknownCategory).length, 0);
    equals("empty category has no next page", unknownCategory.body?.nextCursor, null);

    section("Cursor pagination");
    const first = await get(baseUrl, "/api/v1/products?limit=2");
    equals("first page size", dataOf(first).length, 2);
    const firstCursor = typeof first.body?.nextCursor === "string" ? first.body.nextCursor : null;
    check("first page returns a cursor", firstCursor !== null && firstCursor.length > 0);

    const paged: unknown[] = [...slugs(first)];
    let cursor: string | null = firstCursor;
    let pages = 1;
    while (cursor && pages < 20) {
      const next = await get(baseUrl, `/api/v1/products?limit=2&cursor=${cursor}`);
      paged.push(...slugs(next));
      cursor = typeof next.body?.nextCursor === "string" ? next.body.nextCursor : null;
      pages += 1;
    }
    equals("pagination covers every product once", paged, allSlugs);
    check("pages do not overlap", new Set(paged).size === paged.length);

    const filteredPage = await get(baseUrl, "/api/v1/products?category=desks&limit=1");
    equals("filtered first page", slugs(filteredPage), ["executive-desk"]);
    equals("filtered page has no cursor", filteredPage.body?.nextCursor, null);

    section("Invalid queries are rejected");
    const badCursor = Buffer.from(randomUUID(), "utf8").toString("base64url");
    const unknownCursor = await get(baseUrl, `/api/v1/products?cursor=${badCursor}`);
    equals("cursor for a missing product", unknownCursor.status, 400);
    equals("missing-product cursor code", errorCode(unknownCursor), "VALIDATION_ERROR");

    const junkCursor = await get(baseUrl, "/api/v1/products?cursor=not-a-cursor");
    equals("malformed cursor", junkCursor.status, 400);
    equals("malformed cursor code", errorCode(junkCursor), "VALIDATION_ERROR");

    const tooMany = await get(baseUrl, "/api/v1/products?limit=101");
    equals("limit above the maximum", tooMany.status, 400);
    equals("limit error code", errorCode(tooMany), "VALIDATION_ERROR");

    const zero = await get(baseUrl, "/api/v1/products?limit=0");
    equals("limit below the minimum", zero.status, 400);

    section("Product detail");
    const detail = await get(baseUrl, "/api/v1/products/executive-desk");
    equals("detail status", detail.status, 200);

    const parsedDetail = productDetailSchema.safeParse(detail.body);
    check("detail validates against the shared contract", parsedDetail.success);
    if (!parsedDetail.success) {
      fail("detail contract detail", parsedDetail.error.issues.map((i) => i.message).join("; "));
    }

    if (parsedDetail.success) {
      const desk2 = parsedDetail.data;
      equals("detail name", desk2.name, "Executive Desk");
      equals("detail category", desk2.category, "desks");
      equals("detail base price", desk2.basePrice.amountMinor, 12_000_000);
      equals("detail schema version", desk2.schemaVersion, 1);
      check("detail has a description", desk2.description.length > 30);
      check("detail has at least one image", desk2.images.length >= 1);
      check(
        "detail primary image matches the gallery",
        desk2.imageUrl === desk2.images[0]?.url,
        `${desk2.imageUrl} vs ${desk2.images[0]?.url}`,
      );
      check(
        "detail image is absolute or a local path",
        (desk2.imageUrl ?? "").startsWith("https://") || (desk2.imageUrl ?? "").startsWith("/"),
        String(desk2.imageUrl),
      );
      check("detail image has alt text", (desk2.images[0]?.alt.length ?? 0) > 0);
      equals("detail model path", desk2.model?.url, "/models/executive-desk.glb");
      equals("detail model license", desk2.model?.license, "CC-BY 3.0");
      check(
        "detail model attribution names the author",
        desk2.model?.attribution?.includes("Zsky") ?? false,
      );

      equals(
        "detail option group order",
        desk2.optionGroups.map((group) => group.key),
        ["finish", "hardware", "storage"],
      );
      equals(
        "detail option group labels",
        desk2.optionGroups.map((group) => group.label),
        ["Wood finish", "Hardware", "Storage"],
      );

      const finish = desk2.optionGroups.find((group) => group.key === "finish");
      equals(
        "finish labels",
        finish?.options.map((option) => option.label),
        ["Sheesham", "Walnut", "Oak", "Matte black"],
      );
      equals(
        "finish price adjustments",
        finish?.options.map((option) => option.priceAdjustment.amountMinor),
        [0, 1_800_000, 900_000, 600_000],
      );

      const combinations = desk2.optionGroups.reduce(
        (total, group) => total * group.options.length,
        1,
      );
      equals("detail exposes the 24 real combinations", combinations, 24);
      check(
        "every adjustment is an integer in paisa",
        desk2.optionGroups.every((group) =>
          group.options.every((option) => Number.isInteger(option.priceAdjustment.amountMinor)),
        ),
      );
      check(
        "every adjustment is in PKR",
        desk2.optionGroups.every((group) =>
          group.options.every((option) => option.priceAdjustment.currency === "PKR"),
        ),
      );

      const optionPrices =
        finish?.options.map((option) => option.priceAdjustment.amountMinor) ?? [];
      check(
        "walnut adds PKR 18,000 to the base",
        formatPkr(12_000_000 + (optionPrices[1] ?? 0)).replace(/\u00a0/g, " ") === "PKR 138,000",
      );
    }

    check("detail does not leak status", !detail.rawBody.includes('"status"'));
    check("detail does not leak workspace ids", !detail.rawBody.includes("workspaceId"));
    check("detail does not leak timestamps", !detail.rawBody.includes("createdAt"));
    check(
      "detail sets the shared cache header",
      (detail.headers.get("cache-control") ?? "").includes("max-age=60"),
      String(detail.headers.get("cache-control")),
    );

    const chairDetail = await get(baseUrl, "/api/v1/products/lahore-lounge-chair");
    equals("showcase detail status", chairDetail.status, 200);
    const parsedChair = productDetailSchema.safeParse(chairDetail.body);
    check("showcase detail validates", parsedChair.success);
    if (parsedChair.success) {
      const chairModel = parsedChair.data.model;
      check("showcase detail has a 3D model", chairModel !== null);
      if (chairModel) {
        equals(
          "showcase model is the Poly Haven glTF",
          chairModel.url,
          "/models/polyhaven/armchair-01/ArmChair_01_1k.gltf",
        );
        equals("showcase model license", chairModel.license, "CC0");
        check("showcase model has attribution", Boolean(chairModel.attribution));
      }
      equals("showcase has no option groups", parsedChair.data.optionGroups.length, 0);
      check("showcase still has an image", parsedChair.data.images.length >= 1);
    }

    const missingDetail = await get(baseUrl, "/api/v1/products/no-such-piece");
    equals("unknown slug detail status", missingDetail.status, 404);
    equals("unknown slug detail code", errorCode(missingDetail), "NOT_FOUND");

    const caseDetail = await get(baseUrl, "/api/v1/products/Executive-Desk");
    equals("slugs are case-sensitive", caseDetail.status, 404);

    section("Draft and archived products stay hidden");
    await prisma.product.create({
      data: {
        workspaceId: workspace.id,
        slug: draftSlug,
        name: "Verification Draft",
        description: "Must never appear in the public catalogue.",
        category: "storage",
        basePriceMinor: 9_900_000,
        status: "DRAFT",
      },
    });
    await prisma.product.create({
      data: {
        workspaceId: workspace.id,
        slug: archivedSlug,
        name: "Verification Archive",
        description: "Must never appear in the public catalogue.",
        category: "storage",
        basePriceMinor: 8_800_000,
        status: "ARCHIVED",
      },
    });

    const after = await get(baseUrl, "/api/v1/products");
    equals("draft and archived do not change the count", dataOf(after).length, dataOf(list).length);
    check("draft slug is absent", !after.rawBody.includes(draftSlug));
    check("archived slug is absent", !after.rawBody.includes(archivedSlug));

    const draftDetail = await get(baseUrl, `/api/v1/products/${draftSlug}`);
    equals("draft detail is hidden", draftDetail.status, 404);
    equals("draft detail code", errorCode(draftDetail), "NOT_FOUND");
    const archivedDetail = await get(baseUrl, `/api/v1/products/${archivedSlug}`);
    equals("archived detail is hidden", archivedDetail.status, 404);

    section("CORS-free same-origin read");
    // Public reads need no Origin header and no credentials; a stray Cookie
    // must not change the catalogue either.
    const withCookie = await fetch(new URL("/api/v1/products", baseUrl), {
      headers: { cookie: "session_token=bogus", accept: "application/json" },
    });
    equals("anonymous read with a bogus cookie still succeeds", withCookie.status, 200);
  } finally {
    await prisma.product
      .deleteMany({ where: { workspaceId: workspace.id, slug: { in: [draftSlug, archivedSlug] } } })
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
  console.error("verify-catalogue crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
