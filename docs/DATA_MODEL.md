# FurniGrid — Data Model

**Version:** 1.0
**Status:** Baseline schema for the evaluation MVP
**Source of truth:** [`FurniGrid_SRS.md`](../FurniGrid_SRS.md) (v1.1, §9)

---

## 1. Principles

1. **PostgreSQL + Prisma 7.10.1 (pinned).** One ORM, one migration history, committed seed.
2. **UUID primary keys** for every externally visible resource. No sequential IDs in URLs.
3. **Money is `Int` paisa.** `1 PKR = 100 paisa`. Column names end in `Minor`. Currency is stored explicitly as `"PKR"`.
4. **Snapshots are immutable.** A saved design or quote never changes when the catalogue changes.
5. **Workspace scoping everywhere**, even though the MVP has one workspace. This avoids a painful migration later.
6. **No binaries in the database.** Images are ImgBB URLs; GLBs are static files.
7. **Audit sensitive writes** in the same transaction where practical.

---

## 2. Entity Map

| Entity | MVP | Purpose |
|---|---|---|
| `User` | P0 | Customer/admin identity (Better Auth) |
| `Session`, `Account`, `Verification` | P0 | Better Auth tables |
| `Workspace` | P0 | Store boundary; holds currency and settings |
| `Membership` | P0 | User ↔ workspace role |
| `Product` | P0 | Furniture product and base price |
| `ProductAsset` | P0 | Image (ImgBB) or model (static path) + license metadata |
| `OptionGroup` / `Option` | P0 | Configurable groups and choices |
| `CompatibilityRule` | P0 | Declarative option/dimension constraints |
| `ModelBinding` | P0 | Option → GLB node/material mapping |
| `PriceRule` | P0 | Versioned pricing definition |
| `Design` / `DesignSnapshot` | P0 | Saved design and immutable revisions |
| `QuoteRequest` / `QuoteStatusHistory` | P0 | Quote lifecycle |
| `Conversation` / `AgentMessage` / `AgentRun` / `AgentToolCall` | P0 | Agent persistence and trace |
| `AuditLog` | P0 | Sensitive action history |
| `Notification` | P0 (in-app) | User-facing notifications |
| `ShareLink` | P1 | Revocable read-only sharing |
| `AnalyticsEvent` | P0 | First-party product events |

---

## 3. Relationship Diagram

```mermaid
erDiagram
    Workspace ||--o{ Membership : has
    User ||--o{ Membership : joins
    Workspace ||--o{ Product : owns
    Product ||--o{ ProductAsset : has
    Product ||--o{ OptionGroup : defines
    OptionGroup ||--o{ Option : contains
    Product ||--o{ CompatibilityRule : constrains
    Product ||--o{ PriceRule : prices
    Option ||--o{ ModelBinding : maps
    User ||--o{ Design : saves
    Design ||--o{ DesignSnapshot : versions
    DesignSnapshot ||--o| QuoteRequest : quoted_as
    QuoteRequest ||--o{ QuoteStatusHistory : tracks
    DesignSnapshot ||--o{ ShareLink : shared_by
    User ||--o{ Conversation : starts
    Conversation ||--o{ AgentMessage : contains
    Conversation ||--o{ AgentRun : executes
    AgentRun ||--o{ AgentToolCall : records
    Workspace ||--o{ AuditLog : scopes
```

---

## 4. Prisma Schema Sketch

This is the intended shape, not the final file. Adjust names only with a documented reason.

```prisma
// packages/database/prisma/schema.prisma
generator client {
  provider = "prisma-client"
  output   = "../generated"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

// ---------- Identity ----------
model User {
  id            String   @id @default(uuid()) @db.Uuid
  name          String
  email         String   @unique
  emailVerified Boolean  @default(false)
  image         String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  memberships   Membership[]
  designs       Design[]
  quotes        QuoteRequest[]
  conversations Conversation[]
  notifications Notification[]
  auditLogs     AuditLog[]        @relation("Actor")

  sessions      Session[]
  accounts      Account[]
}

model Session {
  id        String   @id
  userId    String   @db.Uuid
  token     String   @unique
  expiresAt DateTime
  ipAddress String?
  userAgent String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

model Account {
  id                    String    @id
  userId                String    @db.Uuid
  providerId            String
  accountId             String
  accessToken           String?
  refreshToken          String?
  idToken               String?
  accessTokenExpiresAt  DateTime?
  refreshTokenExpiresAt DateTime?
  scope                 String?
  password              String?
  createdAt             DateTime  @default(now())
  updatedAt             DateTime  @updatedAt
  user                  User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([providerId, accountId])
  @@index([userId])
}

model Verification {
  id         String   @id
  identifier String
  value      String
  expiresAt  DateTime
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@index([identifier])
}

// ---------- Tenancy ----------
model Workspace {
  id        String   @id @default(uuid()) @db.Uuid
  name      String
  slug      String   @unique
  currency  String   @default("PKR")
  settings  Json     @default("{}")
  createdAt DateTime @default(now())

  memberships Membership[]
  products    Product[]
  designs     Design[]
  quotes      QuoteRequest[]
  auditLogs   AuditLog[]
}

enum Role {
  CUSTOMER
  ADMIN
}

model Membership {
  id          String    @id @default(uuid()) @db.Uuid
  userId      String    @db.Uuid
  workspaceId String    @db.Uuid
  role        Role      @default(CUSTOMER)
  createdAt   DateTime  @default(now())

  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@unique([userId, workspaceId])
  @@index([workspaceId, role])
}

// ---------- Catalogue ----------
enum ProductStatus {
  DRAFT
  PUBLISHED
  ARCHIVED
}

model Product {
  id              String        @id @default(uuid()) @db.Uuid
  workspaceId     String        @db.Uuid
  slug            String
  name            String
  description     String
  category        String
  basePriceMinor  Int           // paisa
  currency        String        @default("PKR")
  status          ProductStatus @default(DRAFT)
  schemaVersion   Int           @default(1)
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  workspace   Workspace           @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  assets      ProductAsset[]
  optionGroups OptionGroup[]
  rules       CompatibilityRule[]
  priceRules  PriceRule[]
  bindings    ModelBinding[]
  designs     Design[]
  quotes      QuoteRequest[]

  @@unique([workspaceId, slug])
  @@index([workspaceId, status, category])
}

enum AssetType {
  IMAGE
  MODEL
}

model ProductAsset {
  id        String    @id @default(uuid()) @db.Uuid
  productId String    @db.Uuid
  type      AssetType
  url       String              // ImgBB URL or /models/... path
  altText   String?
  sortOrder Int       @default(0)
  metadata  Json      @default("{}") // license, author, source, downloadDate, modifications
  createdAt DateTime  @default(now())

  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)

  @@index([productId, type, sortOrder])
}

model OptionGroup {
  id        String  @id @default(uuid()) @db.Uuid
  productId String  @db.Uuid
  key       String  // "finish", "hardware", "storage"
  label     String
  required  Boolean @default(true)
  sortOrder Int     @default(0)

  product Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  options Option[]

  @@unique([productId, key])
}

model Option {
  id                  String  @id @default(uuid()) @db.Uuid
  groupId             String  @db.Uuid
  key                 String  // "walnut", "seven_drawers"
  label               String
  priceAdjustmentMinor Int    @default(0) // paisa, may be negative
  metadata            Json    @default("{}")
  active              Boolean @default(true)
  sortOrder           Int     @default(0)

  group    OptionGroup    @relation(fields: [groupId], references: [id], onDelete: Cascade)
  bindings ModelBinding[]

  @@unique([groupId, key])
  @@index([groupId, active])
}

model CompatibilityRule {
  id             String   @id @default(uuid()) @db.Uuid
  productId      String   @db.Uuid
  ruleDefinition Json     // see §6
  version        Int      @default(1)
  active         Boolean  @default(true)
  createdAt      DateTime @default(now())

  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)

  @@index([productId, active])
}

model ModelBinding {
  id           String @id @default(uuid()) @db.Uuid
  productId    String @db.Uuid
  optionId     String @db.Uuid
  nodeName     String? // GLB mesh/node name
  materialName String? // GLB material slot
  variantKey   String? // e.g. "finish.walnut"
  metadata     Json    @default("{}")

  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  option  Option  @relation(fields: [optionId], references: [id], onDelete: Cascade)

  @@unique([optionId, nodeName, materialName])
  @@index([productId])
}

model PriceRule {
  id             String   @id @default(uuid()) @db.Uuid
  productId      String   @db.Uuid
  ruleType       String   // "base_plus_options"
  ruleDefinition Json
  version        Int      @default(1)
  active         Boolean  @default(true)
  createdAt      DateTime @default(now())

  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)

  @@index([productId, active])
}

// ---------- Customer artefacts ----------
model Design {
  id                String   @id @default(uuid()) @db.Uuid
  userId            String   @db.Uuid
  workspaceId       String   @db.Uuid
  productId         String   @db.Uuid
  name              String   @default("Untitled design")
  currentSnapshotId String?  @db.Uuid
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  user      User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  workspace Workspace       @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  product   Product         @relation(fields: [productId], references: [id])
  snapshots DesignSnapshot[]

  @@index([userId, updatedAt])
  @@index([workspaceId])
}

model DesignSnapshot {
  id               String   @id @default(uuid()) @db.Uuid
  designId         String   @db.Uuid
  schemaVersion    Int
  configurationJson Json
  priceSnapshotJson Json
  createdAt        DateTime @default(now())

  design  Design        @relation(fields: [designId], references: [id], onDelete: Cascade)
  quotes  QuoteRequest[]
  shares  ShareLink[]

  @@index([designId, createdAt])
}

enum QuoteStatus {
  SUBMITTED
  UNDER_REVIEW
  QUOTED
  ACCEPTED
  DECLINED
  CLOSED
}

model QuoteRequest {
  id             String      @id @default(uuid()) @db.Uuid
  reference      String      @unique // e.g. FG-2026-0001
  userId         String      @db.Uuid
  workspaceId    String      @db.Uuid
  productId      String      @db.Uuid
  snapshotId     String      @db.Uuid
  status         QuoteStatus @default(SUBMITTED)
  contactJson    Json
  notes          String?
  idempotencyKey String      @unique
  createdAt      DateTime    @default(now())
  updatedAt      DateTime    @updatedAt

  user      User                 @relation(fields: [userId], references: [id], onDelete: Cascade)
  workspace Workspace            @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  product   Product              @relation(fields: [productId], references: [id])
  snapshot  DesignSnapshot       @relation(fields: [snapshotId], references: [id])
  history   QuoteStatusHistory[]

  @@index([userId, createdAt])
  @@index([workspaceId, status, createdAt])
}

model QuoteStatusHistory {
  id            String      @id @default(uuid()) @db.Uuid
  quoteRequestId String     @db.Uuid
  fromStatus    QuoteStatus?
  toStatus      QuoteStatus
  actorId       String?     @db.Uuid
  note          String?
  createdAt     DateTime    @default(now())

  quoteRequest QuoteRequest @relation(fields: [quoteRequestId], references: [id], onDelete: Cascade)

  @@index([quoteRequestId, createdAt])
}

// ---------- Agent ----------
enum AgentRunStatus {
  RUNNING
  COMPLETED
  FAILED
  CANCELLED
  LIMIT_REACHED
}

model Conversation {
  id          String   @id @default(uuid()) @db.Uuid
  userId      String?  @db.Uuid // null for guest session
  workspaceId String   @db.Uuid
  productId   String?  @db.Uuid
  createdAt   DateTime @default(now())

  user     User?          @relation(fields: [userId], references: [id], onDelete: SetNull)
  messages AgentMessage[]
  runs     AgentRun[]

  @@index([userId, createdAt])
}

model AgentMessage {
  id                String   @id @default(uuid()) @db.Uuid
  conversationId    String   @db.Uuid
  role              String   // user | assistant | tool
  content           String
  structuredPayload Json?
  createdAt         DateTime @default(now())

  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)

  @@index([conversationId, createdAt])
}

model AgentRun {
  id             String         @id @default(uuid()) @db.Uuid
  conversationId String         @db.Uuid
  status         AgentRunStatus @default(RUNNING)
  provider       String         // groq | mock
  model          String
  usageJson      Json           @default("{}")
  errorCode      String?
  startedAt      DateTime       @default(now())
  completedAt    DateTime?

  conversation Conversation    @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  toolCalls    AgentToolCall[]

  @@index([conversationId, startedAt])
}

model AgentToolCall {
  id            String   @id @default(uuid()) @db.Uuid
  agentRunId    String   @db.Uuid
  toolName      String
  status        String   // ok | error | denied
  inputHash     String   // sha256 of sanitized input
  resultSummary String?
  durationMs    Int
  createdAt     DateTime @default(now())

  run AgentRun @relation(fields: [agentRunId], references: [id], onDelete: Cascade)

  @@index([agentRunId])
}

// ---------- Governance ----------
model AuditLog {
  id           String   @id @default(uuid()) @db.Uuid
  actorId      String?  @db.Uuid
  workspaceId  String   @db.Uuid
  action       String   // product.update, quote.status_change, design.delete, ...
  resourceType String
  resourceId   String?
  metadata     Json     @default("{}")
  createdAt    DateTime @default(now())

  actor     User?     @relation("Actor", fields: [actorId], references: [id], onDelete: SetNull)
  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@index([workspaceId, createdAt])
  @@index([resourceType, resourceId])
}

model Notification {
  id        String    @id @default(uuid()) @db.Uuid
  userId    String    @db.Uuid
  type      String
  payload   Json
  readAt    DateTime?
  createdAt DateTime  @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, readAt])
}

model AnalyticsEvent {
  id         String   @id @default(uuid()) @db.Uuid
  name       String
  userId     String?  @db.Uuid
  sessionId  String?
  properties Json     @default("{}")
  createdAt  DateTime @default(now())

  @@index([name, createdAt])
}

// ---------- P1 ----------
model ShareLink {
  id              String    @id @default(uuid()) @db.Uuid
  designSnapshotId String   @db.Uuid
  tokenHash       String    @unique
  expiresAt       DateTime?
  revokedAt       DateTime?
  createdAt       DateTime  @default(now())

  snapshot DesignSnapshot @relation(fields: [designSnapshotId], references: [id], onDelete: Cascade)

  @@index([designSnapshotId])
}
```

---

## 5. Index and Constraint Checklist

- [ ] `Product` unique on `(workspaceId, slug)`; index on `(workspaceId, status, category)`.
- [ ] `OptionGroup` unique on `(productId, key)`; `Option` unique on `(groupId, key)`.
- [ ] `QuoteRequest.reference` and `QuoteRequest.idempotencyKey` unique.
- [ ] `Design` index on `(userId, updatedAt)` for the account list.
- [ ] `QuoteRequest` index on `(workspaceId, status, createdAt)` for admin triage.
- [ ] Foreign keys with deliberate `onDelete` behavior (`Cascade` for owned children, `SetNull` for audit actors).
- [ ] No nullable money columns; defaults are `0`.
- [ ] `currency` is stored, not assumed, even though it is always `PKR` in the MVP.

---

## 6. Compatibility Rule Format

Declarative JSON, validated by Zod on write and read. The example below is illustrative for a **future scalable product**; the seeded desk has no compatibility rules because all 24 combinations are representable.

```json
{
  "all": [
    { "if": { "group": "width", "option": "w1800" },
      "then": { "group": "legs", "deny": ["hairpin"] } },
    { "if": { "group": "storage", "option": "double_drawer" },
      "then": { "requires": [{ "group": "width", "allow": ["w1600", "w1800"] }] } }
  ],
  "dimensions": {
    "widthMm":  { "min": 1200, "max": 1800, "step": 100 },
    "depthMm":  { "min": 600,  "max": 800,  "step": 50 },
    "heightMm": { "min": 720,  "max": 780,  "step": 10 }
  }
}
```

Violations returned to the client use stable codes: `OPTION_NOT_AVAILABLE`, `INCOMPATIBLE_COMBINATION`, `DIMENSION_OUT_OF_RANGE`, `REQUIRED_GROUP_MISSING`.

---

## 7. Snapshot JSON

```json
{
  "schemaVersion": 1,
  "productId": "8f1c…",
  "productSlug": "executive-desk",
  "configuration": {
    "selections": {
      "finish": "walnut",
      "hardware": "brass",
      "storage": "seven_drawers"
    }
  },
  "price": {
    "currency": "PKR",
    "basePriceMinor": 12000000,
    "adjustments": [
      { "label": "Wood finish: Walnut", "amountMinor": 1800000 },
      { "label": "Storage: Seven drawers", "amountMinor": 2400000 }
    ],
    "totalMinor": 16200000
  },
  "capturedAt": "2026-12-20T10:15:00.000Z"
}
```

`16200000` paisa = **PKR 162,000**. The UI formats this with `Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 })`.

---

## 8. Seed Data Specification

Seed must be idempotent and safe to re-run.

| Record | Value |
|---|---|
| Workspace | `FurniGrid Studio`, slug `furnigrid`, currency `PKR` |
| Admin | `admin@furnigrid.pk` / password from `SEED_ADMIN_PASSWORD` (never hardcoded in git) |
| Customer | `demo@furnigrid.pk` / `SEED_DEMO_PASSWORD`, with one saved design |
| Hero product | Executive Desk, slug `executive-desk`, base **PKR 120,000** (12000000 paisa) |
| Option groups | `finish` (sheesham, walnut, oak, black), `hardware` (brass, black, steel), `storage` (three_drawers, seven_drawers) — exactly the properties the chosen GLB can represent |
| Showcase products | 2–3 published products without full 3D (chair, side table, shelf) using ImgBB images |
| Compatibility rules | None for the seeded desk; it has no cross-group constraint. The validation engine still returns stable violation codes so rules can be added without an API change. |
| Price rules | `base_plus_options` v1 |
| Bindings | Desk only: `finish` targets the two wood materials, `hardware` targets the metal material, `storage` toggles drawer meshes 4–7 |
| Quotes | One seeded submitted quote and one `QUOTED` quote for admin demo |

Seed prices are illustrative and internally consistent: base PKR 120,000 + walnut PKR 18,000 + seven drawers PKR 24,000 = **PKR 162,000**, the same total used in the SRS, API examples, and the Groq spike fixture.

---

## 9. Migrations and Seeding

```bash
# Neon path: the initial migration is already committed, so deploy it.
pnpm db:deploy
pnpm db:seed
pnpm db:verify

# Only if you have a second empty Neon database for SHADOW_DATABASE_URL:
# pnpm db:migrate
```

- `prisma migrate deploy` runs against `DIRECT_URL` during deployment. It needs no shadow database, which is why it is the path used on Neon Free.
- The initial migration was generated offline with `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script`; no database was needed to commit it.
- Seed scripts read secrets from environment; no credentials in the repository.
- `pnpm db:verify` re-checks the seeded contract in 44 read-only assertions, so it is safe to run against the demo database at any time.
- A `--reset` mode is allowed only for local development.

---

## 10. Retention and Deletion

- Deleting a design cascades its snapshots; quotes that reference a snapshot must block deletion or store their own frozen copy. **MVP rule:** a design with an active quote cannot be deleted.
- Conversations older than 90 days may be pruned in a future release; the MVP keeps them but exposes a delete action for the owner.
- Audit logs are retained for the life of the evaluation project.
- No payment data is ever stored.

---

## 11. Data-Model Checklist

- [ ] Every externally exposed ID is a UUID.
- [ ] Every money column is `Int` paisa with an explicit currency.
- [ ] Every query that returns user data is scoped by `userId` or `workspaceId`.
- [ ] Snapshots contain configuration **and** price, and are never updated in place.
- [ ] `QuoteRequest` creation is transactional and idempotent.
- [ ] Seed reproduces a demo-ready catalogue in one command.
- [ ] No secrets, binaries, or full contact details in logs.
