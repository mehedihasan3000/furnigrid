/**
 * Idempotent demo seed for FurniGrid.
 *
 * Run: pnpm db:seed
 * Requires DATABASE_URL or DIRECT_URL plus SEED_ADMIN_PASSWORD and
 * SEED_DEMO_PASSWORD. There are no hardcoded credentials.
 *
 * The seeded desk matches the verified 3D asset bindings (docs/3D_ASSET_PLAN.md):
 * finish = two wood materials, hardware = one metal material, storage = drawer
 * mesh visibility. No width or leg options are invented.
 */

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { config as loadEnv } from "dotenv";

import { PrismaClient, type Prisma } from "../generated/client.js";
import { normalizePgConnectionString } from "../src/connection.js";

const repoRoot = new URL("../../../", import.meta.url);
loadEnv({
  path: [fileURLToPath(new URL(".env.local", repoRoot)), fileURLToPath(new URL(".env", repoRoot))],
  quiet: true,
});

function fail(message: string): never {
  console.error(`seed: ${message}`);
  process.exit(1);
}

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  fail("DATABASE_URL (or DIRECT_URL) is not set. Configure Neon first.");
}

const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const demoPassword = process.env.SEED_DEMO_PASSWORD;
if (!adminPassword || !demoPassword) {
  fail("SEED_ADMIN_PASSWORD and SEED_DEMO_PASSWORD must both be set.");
}
if (adminPassword.length < 8 || demoPassword.length < 8) {
  fail("seed passwords must be at least 8 characters.");
}

// Explicit annotations carry the narrowing into the functions below.
const seedAdminPassword: string = adminPassword;
const seedDemoPassword: string = demoPassword;

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: normalizePgConnectionString(connectionString) }),
});

/**
 * Hosted product photos, when `pnpm images:upload` has run. The mapping is
 * public (ImgBB direct links only), so it is committed and a fresh clone that
 * has not uploaded anything falls back to the local illustrations.
 */
type HostedImage = { url: string; displayUrl?: string; width?: number; height?: number };
let hostedImages: Record<string, HostedImage> = {};
try {
  const raw = await readFile(
    new URL("../../../assets/product-images/imgbb.json", import.meta.url),
    "utf8",
  );
  hostedImages = JSON.parse(raw) as Record<string, HostedImage>;
} catch {
  hostedImages = {};
}

function imageAssetFor(slug: string, fallbackPath: string, altText: string, sortOrder = 0) {
  const hosted = hostedImages[slug];
  return {
    type: "IMAGE" as const,
    url: hosted?.url ?? fallbackPath,
    altText,
    sortOrder,
    metadata: hosted
      ? {
          source: "imgbb",
          pageUrl: hosted.displayUrl ?? null,
          width: hosted.width ?? null,
          height: hosted.height ?? null,
        }
      : {
          source: "local placeholder",
          note: "Run pnpm images:upload to host this image on ImgBB.",
        },
  };
}

// Stable IDs make re-seeding an update, not a duplicate.
const ID = {
  workspace: "11111111-1111-4111-8111-111111111111",
  admin: "22222222-2222-4222-8222-222222222222",
  demo: "33333333-3333-4333-8333-333333333333",
  desk: "44444444-4444-4444-8444-444444444444",
  chair: "55555555-5555-4555-8555-555555555555",
  table: "66666666-6666-4666-8666-666666666666",
  design: "77777777-7777-4777-8777-777777777777",
  snapshotDesk: "88888888-8888-4888-8888-888888888888",
  snapshotDeskAlt: "99999999-9999-4999-8999-999999999999",
  quoteSubmitted: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  quoteQuoted: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  console: "c0000001-0001-4001-8001-000000000001",
  coffeeTable: "c0000002-0002-4002-8002-000000000002",
  cabinet: "c0000003-0003-4003-8003-000000000003",
  dresser: "c0000004-0004-4004-8004-000000000004",
  armchair: "c0000005-0005-4005-8005-000000000005",
  ottoman: "c0000006-0006-4006-8006-000000000006",
  rockingChair: "c0000007-0007-4007-8007-000000000007",
  bookshelf: "c0000008-0008-4008-8008-000000000008",
  sofa: "c0000009-0009-4009-8009-000000000009",
  lowTable: "c0000010-0010-4010-8010-000000000010",
  sideboard: "c0000011-0011-4011-8011-000000000011",
  bed: "c0000012-0012-4012-8012-000000000012",
} as const;

const CAPTURED_AT = "2026-12-16T09:30:00.000Z";
const BASE_PRICE_MINOR = 12_000_000; // PKR 120,000

type GroupSeed = {
  key: string;
  label: string;
  required: boolean;
  options: { key: string; label: string; priceAdjustmentMinor: number }[];
};

const GROUPS: GroupSeed[] = [
  {
    key: "finish",
    label: "Wood finish",
    required: true,
    options: [
      { key: "sheesham", label: "Sheesham", priceAdjustmentMinor: 0 },
      { key: "walnut", label: "Walnut", priceAdjustmentMinor: 1_800_000 },
      { key: "oak", label: "Oak", priceAdjustmentMinor: 900_000 },
      { key: "black", label: "Matte black", priceAdjustmentMinor: 600_000 },
    ],
  },
  {
    key: "hardware",
    label: "Hardware",
    required: true,
    options: [
      { key: "brass", label: "Brass", priceAdjustmentMinor: 0 },
      { key: "black", label: "Matte black", priceAdjustmentMinor: 0 },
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
];

const FINISH_COLORS: Record<string, string> = {
  sheesham: "#6E4A2F",
  walnut: "#4E342E",
  oak: "#B08A5A",
  black: "#262626",
};

const HARDWARE_FINISHES: Record<string, { color: string; metallic: number; roughness: number }> = {
  brass: { color: "#C9A227", metallic: 0.9, roughness: 0.3 },
  black: { color: "#1F1F1F", metallic: 0.6, roughness: 0.45 },
  steel: { color: "#C0C4C8", metallic: 1, roughness: 0.25 },
};

const WOOD_MATERIALS = ["WoodExecutiveDesk1", "Wood1Drawer6_ExecutiveDesk1"] as const;
const METAL_MATERIAL = "Metal1Drawer6_ExecutiveDesk1";
const DRAWER_NODES = [
  "Drawer1_ExecutiveDesk1",
  "Drawer2_ExecutiveDesk1",
  "Drawer3_ExecutiveDesk1",
  "Drawer4_ExecutiveDesk1",
  "Drawer5_ExecutiveDesk1",
  "Drawer6_ExecutiveDesk1",
  "Drawer7_ExecutiveDesk1",
] as const;

function buildSnapshot(selections: Record<string, string>) {
  const adjustments: { label: string; amountMinor: number }[] = [];
  for (const group of GROUPS) {
    const chosen = selections[group.key];
    const option = group.options.find((candidate) => candidate.key === chosen);
    if (!option) {
      throw new Error(`seed data has no option ${group.key}.${chosen}`);
    }
    if (option.priceAdjustmentMinor !== 0) {
      adjustments.push({
        label: `${group.label}: ${option.label}`,
        amountMinor: option.priceAdjustmentMinor,
      });
    }
  }
  const totalMinor =
    BASE_PRICE_MINOR + adjustments.reduce((sum, adjustment) => sum + adjustment.amountMinor, 0);

  return {
    schemaVersion: 1,
    productId: ID.desk,
    productSlug: "executive-desk",
    configuration: { selections },
    price: {
      currency: "PKR",
      basePriceMinor: BASE_PRICE_MINOR,
      adjustments,
      totalMinor,
      priceRuleVersion: 1,
    },
    capturedAt: CAPTURED_AT,
  } satisfies Prisma.InputJsonObject;
}

async function upsertUser(input: {
  id: string;
  email: string;
  name: string;
  password: string;
  role: "ADMIN" | "CUSTOMER";
}) {
  const user = await prisma.user.upsert({
    where: { email: input.email },
    update: { name: input.name, emailVerified: true },
    create: {
      id: input.id,
      email: input.email,
      name: input.name,
      emailVerified: true,
    },
  });

  const password = await hashPassword(input.password);
  await prisma.account.upsert({
    where: {
      providerId_accountId: { providerId: "credential", accountId: user.id },
    },
    update: { password },
    create: {
      id: randomUUID(),
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
      password,
    },
  });

  await prisma.membership.upsert({
    where: { userId_workspaceId: { userId: user.id, workspaceId: ID.workspace } },
    update: { role: input.role },
    create: { userId: user.id, workspaceId: ID.workspace, role: input.role },
  });

  return user;
}

async function seedCatalogue() {
  const product = await prisma.product.upsert({
    where: { workspaceId_slug: { workspaceId: ID.workspace, slug: "executive-desk" } },
    update: {
      name: "Executive Desk",
      description:
        "A seven-drawer executive desk with a solid wood body and metal hardware, sized for a home office. Configure the finish, hardware, and drawer count.",
      category: "desks",
      basePriceMinor: BASE_PRICE_MINOR,
      currency: "PKR",
      status: "PUBLISHED",
      schemaVersion: 1,
    },
    create: {
      id: ID.desk,
      workspaceId: ID.workspace,
      slug: "executive-desk",
      name: "Executive Desk",
      description:
        "A seven-drawer executive desk with a solid wood body and metal hardware, sized for a home office. Configure the finish, hardware, and drawer count.",
      category: "desks",
      basePriceMinor: BASE_PRICE_MINOR,
      currency: "PKR",
      status: "PUBLISHED",
      schemaVersion: 1,
    },
  });

  const optionIds = new Map<string, string>();
  for (const [groupIndex, group] of GROUPS.entries()) {
    const groupRow = await prisma.optionGroup.upsert({
      where: { productId_key: { productId: product.id, key: group.key } },
      update: { label: group.label, required: group.required, sortOrder: groupIndex },
      create: {
        productId: product.id,
        key: group.key,
        label: group.label,
        required: group.required,
        sortOrder: groupIndex,
      },
    });

    for (const [optionIndex, option] of group.options.entries()) {
      const optionRow = await prisma.option.upsert({
        where: { groupId_key: { groupId: groupRow.id, key: option.key } },
        update: {
          label: option.label,
          priceAdjustmentMinor: option.priceAdjustmentMinor,
          active: true,
          sortOrder: optionIndex,
        },
        create: {
          groupId: groupRow.id,
          key: option.key,
          label: option.label,
          priceAdjustmentMinor: option.priceAdjustmentMinor,
          sortOrder: optionIndex,
        },
      });
      optionIds.set(`${group.key}.${option.key}`, optionRow.id);
    }
  }

  // Drop groups and options that are no longer part of the verified asset.
  await prisma.optionGroup.deleteMany({
    where: { productId: product.id, key: { notIn: GROUPS.map((group) => group.key) } },
  });

  await prisma.productAsset.deleteMany({ where: { productId: product.id } });
  await prisma.productAsset.createMany({
    data: [
      {
        productId: product.id,
        type: "MODEL",
        url: "/models/executive-desk.glb",
        altText: "Executive desk 3D model",
        sortOrder: 0,
        metadata: {
          license: "CC-BY 3.0",
          author: "Zsky",
          source: "https://poly.pizza/m/maMILE0taC",
          modifications: "deduplicated and pruned with glTF-Transform",
          attribution:
            '"Executive Desk" by Zsky, licensed CC-BY 3.0, via Poly Pizza. Modified: deduplicated and pruned.',
        },
      },
      {
        productId: product.id,
        ...imageAssetFor(
          "executive-desk",
          "/fallback/executive-desk.svg",
          "Executive desk with a walnut finish",
        ),
      },
    ],
  });

  // Bindings are rebuilt on every seed so they always match the asset.
  await prisma.modelBinding.deleteMany({ where: { productId: product.id } });
  const bindings: Prisma.ModelBindingCreateManyInput[] = [];

  for (const [finishKey, color] of Object.entries(FINISH_COLORS)) {
    const optionId = optionIds.get(`finish.${finishKey}`);
    if (!optionId) throw new Error(`missing finish option ${finishKey}`);
    for (const materialName of WOOD_MATERIALS) {
      bindings.push({
        productId: product.id,
        optionId,
        materialName,
        variantKey: `finish.${finishKey}`,
        metadata: { technique: "material", baseColor: color, roughness: 0.45 },
      });
    }
  }

  for (const [hardwareKey, finish] of Object.entries(HARDWARE_FINISHES)) {
    const optionId = optionIds.get(`hardware.${hardwareKey}`);
    if (!optionId) throw new Error(`missing hardware option ${hardwareKey}`);
    bindings.push({
      productId: product.id,
      optionId,
      materialName: METAL_MATERIAL,
      variantKey: `hardware.${hardwareKey}`,
      metadata: {
        technique: "material",
        baseColor: finish.color,
        metallic: finish.metallic,
        roughness: finish.roughness,
      },
    });
  }

  for (const drawerNode of DRAWER_NODES.slice(3)) {
    const optionId = optionIds.get("storage.three_drawers");
    if (!optionId) throw new Error("missing storage.three_drawers");
    bindings.push({
      productId: product.id,
      optionId,
      nodeName: drawerNode,
      variantKey: "storage.three_drawers",
      metadata: { technique: "visibility", visible: false },
    });
  }

  for (const drawerNode of DRAWER_NODES) {
    const optionId = optionIds.get("storage.seven_drawers");
    if (!optionId) throw new Error("missing storage.seven_drawers");
    bindings.push({
      productId: product.id,
      optionId,
      nodeName: drawerNode,
      variantKey: "storage.seven_drawers",
      metadata: { technique: "visibility", visible: true },
    });
  }

  await prisma.modelBinding.createMany({ data: bindings });

  await prisma.compatibilityRule.deleteMany({ where: { productId: product.id } });
  await prisma.priceRule.deleteMany({ where: { productId: product.id } });
  await prisma.priceRule.create({
    data: {
      productId: product.id,
      ruleType: "base_plus_options",
      version: 1,
      ruleDefinition: {
        basePriceMinor: BASE_PRICE_MINOR,
        currency: "PKR",
        adjustmentSource: "Option.priceAdjustmentMinor",
      },
    },
  });

  // Image-only showcase products (no configurator in the MVP).
  const showcase = [
    {
      id: ID.chair,
      slug: "lahore-lounge-chair",
      name: "Lahore Lounge Chair",
      description: "A low-slung lounge chair with a solid wood frame and woven seat.",
      category: "chairs",
      basePriceMinor: 4_500_000,
      image: "/fallback/lounge-chair.svg",
      model: {
        url: "/models/polyhaven/armchair-01/ArmChair_01_1k.gltf",
        license: "CC0",
        author: "Kirill Sannikov",
        source: "https://polyhaven.com/a/ArmChair_01",
        attribution: '"Arm Chair 01" by Kirill Sannikov, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.table,
      slug: "multan-side-table",
      name: "Multan Side Table",
      description: "A compact side table with a hand-finished top and tapered legs.",
      category: "tables",
      basePriceMinor: 2_200_000,
      image: "/fallback/side-table.svg",
      model: {
        url: "/models/polyhaven/wooden-table-02/WoodenTable_02_1k.gltf",
        license: "CC0",
        author: "Fran Calvente",
        source: "https://polyhaven.com/a/WoodenTable_02",
        attribution: '"Wooden Table 02" by Fran Calvente, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.console,
      slug: "sialkot-console",
      name: "Sialkot Console",
      description: "A carved wooden console with turned legs and a deep, hand-finished top.",
      category: "tables",
      basePriceMinor: 8_500_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/sialkot-console/ClassicConsole_01_1k.gltf",
        license: "CC0",
        author: "Kirill Sannikov",
        source: "https://polyhaven.com/a/ClassicConsole_01",
        attribution: '"Classic Console 01" by Kirill Sannikov, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.coffeeTable,
      slug: "peshawar-coffee-table",
      name: "Peshawar Coffee Table",
      description: "A vintage coffee table with a distressed painted top and a carved apron.",
      category: "tables",
      basePriceMinor: 3_800_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/peshawar-coffee-table/CoffeeTable_01_1k.gltf",
        license: "CC0",
        author: "Fernando Quinn",
        source: "https://polyhaven.com/a/CoffeeTable_01",
        attribution: '"Coffee Table 01" by Fernando Quinn, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.cabinet,
      slug: "kasur-cabinet",
      name: "Kasur Cabinet",
      description: "A tall wooden cabinet with carved panels, iron hinges, and stacked shelving.",
      category: "storage",
      basePriceMinor: 9_500_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/kasur-cabinet/GothicCabinet_01_1k.gltf",
        license: "CC0",
        author: "Kirill Sannikov",
        source: "https://polyhaven.com/a/GothicCabinet_01",
        attribution: '"Gothic Cabinet 01" by Kirill Sannikov, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.dresser,
      slug: "sargodha-dresser",
      name: "Sargodha Dresser",
      description: "A three-drawer wooden commode with carved arches and classic trim.",
      category: "storage",
      basePriceMinor: 7_200_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/sargodha-dresser/GothicCommode_01_1k.gltf",
        license: "CC0",
        author: "Kirill Sannikov",
        source: "https://polyhaven.com/a/GothicCommode_01",
        attribution: '"Gothic Commode 01" by Kirill Sannikov, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.armchair,
      slug: "islamabad-armchair",
      name: "Islamabad Armchair",
      description: "A wooden armchair with a curved back and soft green upholstery.",
      category: "chairs",
      basePriceMinor: 5_500_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/islamabad-armchair/GreenChair_01_1k.gltf",
        license: "CC0",
        author: "Kirill Sannikov",
        source: "https://polyhaven.com/a/GreenChair_01",
        attribution: '"Green Chair 01" by Kirill Sannikov, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.ottoman,
      slug: "quetta-ottoman",
      name: "Quetta Ottoman",
      description: "A stacked leather ottoman with stitched cushioning and short dark feet.",
      category: "chairs",
      basePriceMinor: 2_500_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/quetta-ottoman/Ottoman_01_1k.gltf",
        license: "CC0",
        author: "Caspian Fortune",
        source: "https://polyhaven.com/a/Ottoman_01",
        attribution: '"Ottoman 01" by Caspian Fortune, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.rockingChair,
      slug: "murree-rocking-chair",
      name: "Murree Rocking Chair",
      description: "A solid-wood rocking chair with a slatted back and curved rockers.",
      category: "chairs",
      basePriceMinor: 4_200_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/murree-rocking-chair/Rockingchair_01_1k.gltf",
        license: "CC0",
        author: "Jorge Camacho",
        source: "https://polyhaven.com/a/Rockingchair_01",
        attribution: '"Rockingchair 01" by Jorge Camacho, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.bookshelf,
      slug: "faisalabad-bookshelf",
      name: "Faisalabad Bookshelf",
      description: "A tall, weathered wooden shelf for books, objects, and everyday storage.",
      category: "storage",
      basePriceMinor: 6_500_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/faisalabad-bookshelf/Shelf_01_1k.gltf",
        license: "CC0",
        author: "Gabriel Radić",
        source: "https://polyhaven.com/a/Shelf_01",
        attribution: '"Shelf 01" by Gabriel Radić, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.sofa,
      slug: "karachi-sofa",
      name: "Karachi Sofa",
      description: "An upholstered wooden sofa with a carved frame and room for two.",
      category: "seating",
      basePriceMinor: 11_000_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/karachi-sofa/Sofa_01_1k.gltf",
        license: "CC0",
        author: "Kirill Sannikov",
        source: "https://polyhaven.com/a/Sofa_01",
        attribution: '"Sofa 01" by Kirill Sannikov, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.lowTable,
      slug: "hyderabad-low-table",
      name: "Hyderabad Low Table",
      description: "A vintage wooden table with warm patina, visible grain, and a stretcher base.",
      category: "tables",
      basePriceMinor: 3_200_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/hyderabad-low-table/WoodenTable_01_1k.gltf",
        license: "CC0",
        author: "Ethan Place",
        source: "https://polyhaven.com/a/WoodenTable_01",
        attribution: '"Wooden Table 01" by Ethan Place, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.sideboard,
      slug: "rawalpindi-sideboard",
      name: "Rawalpindi Sideboard",
      description: "A worn wooden sideboard with drawers, a mesh cabinet door, and metal trim.",
      category: "storage",
      basePriceMinor: 8_800_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/rawalpindi-sideboard/WoodenTable_03_1k.gltf",
        license: "CC0",
        author: "Gabriel Radić",
        source: "https://polyhaven.com/a/WoodenTable_03",
        attribution: '"Wooden Table 03" by Gabriel Radić, CC0, via Poly Haven.',
      },
    },
    {
      id: ID.bed,
      slug: "swat-bed",
      name: "Swat Bed",
      description: "A four-poster wooden bed with a carved headboard and a rich dark finish.",
      category: "beds",
      basePriceMinor: 14_500_000,
      image: "/fallback/furniture.svg",
      model: {
        url: "/models/polyhaven/swat-bed/GothicBed_01_1k.gltf",
        license: "CC0",
        author: "Kirill Sannikov",
        source: "https://polyhaven.com/a/GothicBed_01",
        attribution: '"Gothic Bed 01" by Kirill Sannikov, CC0, via Poly Haven.',
      },
    },
  ];

  for (const item of showcase) {
    const row = await prisma.product.upsert({
      where: { workspaceId_slug: { workspaceId: ID.workspace, slug: item.slug } },
      update: {
        name: item.name,
        description: item.description,
        category: item.category,
        basePriceMinor: item.basePriceMinor,
        status: "PUBLISHED",
      },
      create: {
        id: item.id,
        workspaceId: ID.workspace,
        slug: item.slug,
        name: item.name,
        description: item.description,
        category: item.category,
        basePriceMinor: item.basePriceMinor,
        status: "PUBLISHED",
        schemaVersion: 1,
      },
    });

    await prisma.productAsset.deleteMany({ where: { productId: row.id } });
    await prisma.productAsset.create({
      data: {
        productId: row.id,
        ...imageAssetFor(item.slug, item.image, item.name),
      },
    });
    if (item.model) {
      await prisma.productAsset.create({
        data: {
          productId: row.id,
          type: "MODEL",
          url: item.model.url,
          altText: `${item.name} 3D model`,
          sortOrder: 0,
          metadata: {
            license: item.model.license,
            author: item.model.author,
            source: item.model.source,
            attribution: item.model.attribution,
          },
        },
      });
    }
  }

  return product;
}

async function seedCustomerArtefacts() {
  const walnutSnapshot = buildSnapshot({
    finish: "walnut",
    hardware: "brass",
    storage: "seven_drawers",
  });
  const oakSnapshot = buildSnapshot({
    finish: "oak",
    hardware: "black",
    storage: "three_drawers",
  });

  await prisma.design.upsert({
    where: { id: ID.design },
    update: { name: "Study desk", currentSnapshotId: ID.snapshotDesk },
    create: {
      id: ID.design,
      userId: ID.demo,
      workspaceId: ID.workspace,
      productId: ID.desk,
      name: "Study desk",
      currentSnapshotId: ID.snapshotDesk,
    },
  });

  // Snapshots are immutable: re-seeding must not rewrite a captured price.
  await prisma.designSnapshot.upsert({
    where: { id: ID.snapshotDesk },
    update: {},
    create: {
      id: ID.snapshotDesk,
      designId: ID.design,
      schemaVersion: 1,
      configurationJson: walnutSnapshot.configuration,
      priceSnapshotJson: walnutSnapshot,
    },
  });
  await prisma.designSnapshot.upsert({
    where: { id: ID.snapshotDeskAlt },
    update: {},
    create: {
      id: ID.snapshotDeskAlt,
      designId: ID.design,
      schemaVersion: 1,
      configurationJson: oakSnapshot.configuration,
      priceSnapshotJson: oakSnapshot,
    },
  });

  const ayesha = {
    fullName: "Ayesha Khan",
    phone: "+92 300 1234567",
    city: "Lahore",
    email: "ayesha@example.com",
  };

  await prisma.quoteRequest.upsert({
    where: { id: ID.quoteSubmitted },
    update: {
      status: "SUBMITTED",
      contactJson: ayesha,
      notes: "Please confirm the delivery time to DHA Phase 5.",
    },
    create: {
      id: ID.quoteSubmitted,
      reference: "FG-2026-0001",
      userId: ID.demo,
      workspaceId: ID.workspace,
      productId: ID.desk,
      snapshotId: ID.snapshotDesk,
      status: "SUBMITTED",
      contactJson: ayesha,
      notes: "Please confirm the delivery time to DHA Phase 5.",
      idempotencyKey: "seed-quote-0001",
      createdAt: new Date("2026-12-16T10:00:00.000Z"),
    },
  });

  await prisma.quoteRequest.upsert({
    where: { id: ID.quoteQuoted },
    update: {
      status: "QUOTED",
      contactJson: ayesha,
      notes: "Interested in the oak finish with three drawers.",
    },
    create: {
      id: ID.quoteQuoted,
      reference: "FG-2026-0002",
      userId: ID.demo,
      workspaceId: ID.workspace,
      productId: ID.desk,
      snapshotId: ID.snapshotDeskAlt,
      status: "QUOTED",
      contactJson: ayesha,
      notes: "Interested in the oak finish with three drawers.",
      idempotencyKey: "seed-quote-0002",
      createdAt: new Date("2026-12-16T11:00:00.000Z"),
    },
  });

  await prisma.quoteStatusHistory.deleteMany({
    where: { quoteRequestId: { in: [ID.quoteSubmitted, ID.quoteQuoted] } },
  });

  await prisma.quoteStatusHistory.createMany({
    data: [
      {
        quoteRequestId: ID.quoteSubmitted,
        fromStatus: null,
        toStatus: "SUBMITTED",
        note: "Seed: quote submitted.",
        createdAt: new Date("2026-12-16T10:00:00.000Z"),
      },
      {
        quoteRequestId: ID.quoteQuoted,
        fromStatus: null,
        toStatus: "SUBMITTED",
        note: "Seed: quote submitted.",
        createdAt: new Date("2026-12-16T11:00:00.000Z"),
      },
      {
        quoteRequestId: ID.quoteQuoted,
        fromStatus: "SUBMITTED",
        toStatus: "UNDER_REVIEW",
        note: "Seed: assigned to the sales queue.",
        createdAt: new Date("2026-12-16T11:05:00.000Z"),
      },
      {
        quoteRequestId: ID.quoteQuoted,
        fromStatus: "UNDER_REVIEW",
        toStatus: "QUOTED",
        actorId: ID.admin,
        note: "Seed: quotation prepared.",
        createdAt: new Date("2026-12-16T11:30:00.000Z"),
      },
    ],
  });
}

async function main() {
  console.log("seed: starting");

  await prisma.workspace.upsert({
    where: { slug: "furnigrid" },
    update: { name: "FurniGrid Studio", currency: "PKR" },
    create: {
      id: ID.workspace,
      name: "FurniGrid Studio",
      slug: "furnigrid",
      currency: "PKR",
    },
  });

  await upsertUser({
    id: ID.admin,
    email: "admin@furnigrid.pk",
    name: "FurniGrid Admin",
    password: seedAdminPassword,
    role: "ADMIN",
  });
  await upsertUser({
    id: ID.demo,
    email: "demo@furnigrid.pk",
    name: "Ayesha Khan",
    password: seedDemoPassword,
    role: "CUSTOMER",
  });

  await seedCatalogue();
  await seedCustomerArtefacts();

  const counts = {
    products: await prisma.product.count(),
    optionGroups: await prisma.optionGroup.count(),
    options: await prisma.option.count(),
    bindings: await prisma.modelBinding.count(),
    designs: await prisma.design.count(),
    quotes: await prisma.quoteRequest.count(),
  };

  console.log("seed: done", counts);
  console.log("seed: accounts admin@furnigrid.pk / demo@furnigrid.pk (passwords from env)");
}

main()
  .catch((error: unknown) => {
    console.error("seed: failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
