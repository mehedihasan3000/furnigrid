/**
 * Verifies a deployed FurniGrid database against the seeded contract.
 *
 * Run: pnpm db:verify
 *
 * This is intentionally read-only and independent of the Prisma client: it
 * asserts the state a reviewer would check by hand — migration applied, the
 * seeded desk matches the real GLB bindings, stored snapshot prices agree with
 * the catalogue, and the seeded accounts can actually verify their password.
 */

import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { verifyPassword } from "better-auth/crypto";
import { config as loadEnv } from "dotenv";
import { Client } from "pg";

import { normalizePgConnectionString } from "../src/connection.js";

const repoRoot = new URL("../../../", import.meta.url);
loadEnv({
  path: [fileURLToPath(new URL(".env.local", repoRoot)), fileURLToPath(new URL(".env", repoRoot))],
  quiet: true,
});

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("verify: DATABASE_URL (or DIRECT_URL) is not set.");
  process.exit(1);
}

const DESK_SLUG = "executive-desk";
const BASE_PRICE_MINOR = 12_000_000;
const EXPECTED_GROUPS = ["finish", "hardware", "storage"];
const WOOD_MATERIALS = ["WoodExecutiveDesk1", "Wood1Drawer6_ExecutiveDesk1"];
const METAL_MATERIAL = "Metal1Drawer6_ExecutiveDesk1";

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

/** Key order is irrelevant for JSON columns, so compare canonically. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

function equal<T>(label: string, actual: T, expected: T) {
  if (JSON.stringify(canonical(actual)) === JSON.stringify(canonical(expected))) {
    pass(label);
  } else {
    fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function truthy(label: string, condition: boolean, detail = "condition is false") {
  if (condition) pass(label);
  else fail(label, detail);
}

function section(title: string) {
  console.log(`\n${title}`);
}

type Row = Record<string, unknown>;
type Json = Record<string, unknown>;

const client = new Client({ connectionString: normalizePgConnectionString(connectionString) });
await client.connect();

const query = async (sql: string, params: unknown[] = []): Promise<Row[]> =>
  (await client.query(sql, params)).rows as Row[];

async function main() {
  section("Migration");
  const migrations = await query(
    `SELECT migration_name, finished_at FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY started_at`,
  );
  equal(
    "one migration applied",
    migrations.map((row) => row.migration_name),
    ["20261216000000_init"],
  );
  truthy(
    "migration finished_at is populated",
    migrations.every((row) => row.finished_at instanceof Date),
  );

  section("Catalogue");
  const products = await query(
    `SELECT id, slug, status, "basePriceMinor", currency, "schemaVersion" FROM "Product" ORDER BY slug`,
  );
  equal(
    "three products, all published",
    products.map((row) => `${row.slug}:${row.status}`),
    ["executive-desk:PUBLISHED", "lahore-lounge-chair:PUBLISHED", "multan-side-table:PUBLISHED"],
  );

  const desk = products.find((row) => row.slug === DESK_SLUG);
  truthy("hero desk exists", Boolean(desk));
  if (!desk) return;

  equal("hero desk base price", Number(desk.basePriceMinor), BASE_PRICE_MINOR);
  equal("hero desk currency", desk.currency, "PKR");
  equal("hero desk schema version", Number(desk.schemaVersion), 1);

  section("Option groups (must match the GLB, nothing invented)");
  const groups = await query(
    `SELECT g.id, g.key, g.label, g.required, COUNT(o.id)::int AS options
       FROM "OptionGroup" g LEFT JOIN "Option" o ON o."groupId" = g.id
      WHERE g."productId" = $1
      GROUP BY g.id ORDER BY g."sortOrder"`,
    [desk.id],
  );
  equal(
    "exactly finish, hardware, storage",
    groups.map((row) => row.key),
    EXPECTED_GROUPS,
  );
  equal(
    "option counts per group",
    groups.map((row) => Number(row.options)),
    [4, 3, 2],
  );
  truthy(
    "every group is required",
    groups.every((row) => row.required === true),
  );

  const stale = await query(
    `SELECT key FROM "OptionGroup" WHERE key IN ('legs', 'width', 'dimensions', 'size')`,
  );
  equal("no invented dimension or leg groups", stale.length, 0);

  const options = await query(
    `SELECT o.key, o."groupId", o."priceAdjustmentMinor", o.active FROM "Option" o
       JOIN "OptionGroup" g ON g.id = o."groupId"
      WHERE g."productId" = $1`,
    [desk.id],
  );
  equal("option count", options.length, 9);
  truthy(
    "all options active",
    options.every((row) => row.active === true),
  );
  equal(
    "every key is unique within its group",
    new Set(options.map((row) => `${String(row.groupId)}:${String(row.key)}`)).size,
    9,
  );

  section("Bindings");
  const bindings = await query(
    `SELECT "materialName", "nodeName", "variantKey", metadata FROM "ModelBinding" WHERE "productId" = $1`,
    [desk.id],
  );
  equal("binding count", bindings.length, 22);

  const materialRows = bindings.filter((row) => row.materialName !== null);
  const nodeRows = bindings.filter((row) => row.nodeName !== null);
  equal("material bindings", materialRows.length, 11);
  equal("visibility bindings", nodeRows.length, 11);

  const woodMaterials = [
    ...new Set(
      materialRows
        .filter((row) => String(row.variantKey).startsWith("finish."))
        .map((row) => row.materialName),
    ),
  ].sort();
  equal("finish targets both wood materials", woodMaterials, [...WOOD_MATERIALS].sort());

  const metalMaterials = [
    ...new Set(
      materialRows
        .filter((row) => String(row.variantKey).startsWith("hardware."))
        .map((row) => row.materialName),
    ),
  ];
  equal("hardware targets the metal material", metalMaterials, [METAL_MATERIAL]);

  const hidden = nodeRows.filter(
    (row) =>
      row.variantKey === "storage.three_drawers" &&
      (row.metadata as Json | null)?.visible === false,
  );
  const shown = nodeRows.filter(
    (row) =>
      row.variantKey === "storage.seven_drawers" && (row.metadata as Json | null)?.visible === true,
  );
  equal("three drawers hides drawers 4-7", hidden.length, 4);
  equal("seven drawers shows all 7", shown.length, 7);

  const finishOptions = await query(
    `SELECT o.key FROM "Option" o JOIN "OptionGroup" g ON g.id = o."groupId"
      WHERE g."productId" = $1 AND g.key = 'finish'`,
    [desk.id],
  );
  equal(
    "every finish has a colour",
    materialRows.filter((row) => String(row.variantKey).startsWith("finish.")).length,
    finishOptions.length * WOOD_MATERIALS.length,
  );

  section("Price rules");
  const priceRules = await query(
    `SELECT "ruleType", version, active FROM "PriceRule" WHERE "productId" = $1`,
    [desk.id],
  );
  equal("one active base_plus_options v1 rule", priceRules, [
    { ruleType: "base_plus_options", version: 1, active: true },
  ]);
  const compatibilityRules = await query(
    `SELECT COUNT(*)::int AS count FROM "CompatibilityRule" WHERE "productId" = $1`,
    [desk.id],
  );
  equal("no compatibility rules needed for this desk", Number(compatibilityRules[0]?.count), 0);

  section("Design snapshots");
  const designs = await query(
    `SELECT d.id, d.name, d."currentSnapshotId", COUNT(s.id)::int AS snapshots
       FROM "Design" d LEFT JOIN "DesignSnapshot" s ON s."designId" = d.id
      GROUP BY d.id`,
  );
  equal("one design", designs.length, 1);
  equal("design has two snapshots", designs[0] ? Number(designs[0].snapshots) : -1, 2);

  const snapshots = await query(
    `SELECT id, "configurationJson", "priceSnapshotJson" FROM "DesignSnapshot" ORDER BY id`,
  );
  for (const snapshot of snapshots) {
    const configuration = snapshot.configurationJson as Json;
    const price = snapshot.priceSnapshotJson as Json;
    const selections = (configuration?.selections ?? {}) as Record<string, string>;

    const expected = options.reduce((total, option) => {
      const group = groups.find((candidate) => candidate.id === option.groupId);
      return group && selections[String(group.key)] === option.key
        ? total + Number(option.priceAdjustmentMinor)
        : total;
    }, BASE_PRICE_MINOR);

    const storedTotal = Number((price?.price as Json | undefined)?.totalMinor);
    equal(
      `snapshot ${String(snapshot.id).slice(0, 8)} total matches catalogue`,
      storedTotal,
      expected,
    );
  }

  const walnut = snapshots.find(
    (snapshot) =>
      ((snapshot.configurationJson as Json)?.selections as Json | undefined)?.finish === "walnut",
  );
  truthy("walnut snapshot exists", Boolean(walnut));
  if (walnut) {
    equal(
      "walnut snapshot is the PKR 162,000 example",
      Number(((walnut.priceSnapshotJson as Json)?.price as Json).totalMinor),
      16_200_000,
    );
    equal("walnut snapshot selections", (walnut.configurationJson as Json).selections, {
      finish: "walnut",
      hardware: "brass",
      storage: "seven_drawers",
    });
  }

  section("Quote requests");
  const quotes = await query(
    `SELECT id AS "quoteRequestId", reference, status, "snapshotId", "idempotencyKey"
       FROM "QuoteRequest" ORDER BY reference`,
  );
  equal(
    "two quotes with stable references",
    quotes.map((row) => `${row.reference}:${row.status}`),
    ["FG-2026-0001:SUBMITTED", "FG-2026-0002:QUOTED"],
  );
  equal("idempotency keys are unique", new Set(quotes.map((row) => row.idempotencyKey)).size, 2);

  const history = await query(
    `SELECT "quoteRequestId", "fromStatus", "toStatus" FROM "QuoteStatusHistory" ORDER BY "createdAt"`,
  );
  equal("status history rows", history.length, 4);
  equal(
    "history chains SUBMITTED -> UNDER_REVIEW -> QUOTED",
    history
      .filter((row) => row.quoteRequestId === quotes[1]?.quoteRequestId)
      .map((row) => `${row.fromStatus ?? "null"}->${row.toStatus}`),
    ["null->SUBMITTED", "SUBMITTED->UNDER_REVIEW", "UNDER_REVIEW->QUOTED"],
  );

  section("Accounts");
  const users = await query(
    `SELECT u.id, u.email, m.role, a.password
       FROM "User" u
       LEFT JOIN "Membership" m ON m."userId" = u.id
       LEFT JOIN "Account" a ON a."userId" = u.id AND a."providerId" = 'credential'
      ORDER BY u.email`,
  );
  equal(
    "two seeded users with roles",
    users.map((row) => `${row.email}:${row.role}`),
    ["admin@furnigrid.pk:ADMIN", "demo@furnigrid.pk:CUSTOMER"],
  );
  truthy(
    "both users have a credential password hash",
    users.every((row) => typeof row.password === "string" && row.password.length > 0),
  );

  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (adminPassword && demoPassword) {
    for (const [email, password] of [
      ["admin@furnigrid.pk", adminPassword],
      ["demo@furnigrid.pk", demoPassword],
    ] as const) {
      const user = users.find((row) => row.email === email);
      const verified = user
        ? await verifyPassword({ hash: String(user.password), password })
        : false;
      truthy(
        `${email} verifies with the seeded password`,
        verified,
        "password hash did not verify",
      );
    }
  } else {
    console.log("  skip password verification (SEED_* passwords not set)");
  }

  section("Assets on disk");
  const assets = await query(
    `SELECT p.slug, a.type, a.url FROM "ProductAsset" a JOIN "Product" p ON p.id = a."productId" ORDER BY p.slug, a.type`,
  );
  const publicDir = fileURLToPath(new URL("../../../apps/web/public/", import.meta.url));
  for (const asset of assets) {
    const url = String(asset.url);
    if (!url.startsWith("/")) {
      pass(`${asset.slug} ${asset.type} is remote (${url})`);
      continue;
    }
    const file = publicDir + url.slice(1);
    truthy(
      `${asset.slug} ${asset.type} exists (${url})`,
      existsSync(file) && statSync(file).size > 0,
      `missing or empty: ${file}`,
    );
  }

  section("Counts");
  const counts = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM "Product") AS products,
       (SELECT COUNT(*)::int FROM "OptionGroup") AS groups,
       (SELECT COUNT(*)::int FROM "Option") AS options,
       (SELECT COUNT(*)::int FROM "ModelBinding") AS bindings,
       (SELECT COUNT(*)::int FROM "Design") AS designs,
       (SELECT COUNT(*)::int FROM "DesignSnapshot") AS snapshots,
       (SELECT COUNT(*)::int FROM "QuoteRequest") AS quotes`,
  );
  equal("row counts", counts[0], {
    products: 3,
    groups: 3,
    options: 9,
    bindings: 22,
    designs: 1,
    snapshots: 2,
    quotes: 2,
  });
}

try {
  await main();
} finally {
  await client.end();
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
