# FurniGrid — API Specification

**Version:** 1.0
**Status:** Baseline contract for the evaluation MVP
**Source of truth:** [`FurniGrid_SRS.md`](../FurniGrid_SRS.md) (v1.1, §10)

Base path: **`/api/v1`** (served by Express on Render, reached through the Next.js same-origin proxy).

---

## 1. Conventions

| Concern | Rule |
|---|---|
| Format | JSON only (`application/json; charset=utf-8`) |
| IDs | UUID v4 strings; never sequential |
| Money | Integer **paisa** in `*Minor` fields + explicit `currency: "PKR"` |
| Dates | ISO 8601 UTC strings |
| Casing | `camelCase` in JSON and in Prisma models; PostgreSQL identifiers follow the Prisma schema |
| Versioning | Path version `/api/v1`; breaking changes require `/api/v2` |
| Validation | Zod schemas in `packages/contracts`, shared by web and API |
| Auth | Better Auth session cookie (HttpOnly, Secure, SameSite=Lax) |
| Idempotency | `Idempotency-Key` header required on quote creation |
| Pagination | `?limit=20&cursor=<opaque>`; response includes `nextCursor` |
| Rate limits | Per-IP for public endpoints, per-user for authenticated writes |
| Request ID | `x-request-id` echoed in every response and error |

### 1.1 Response envelope

Single resources are returned directly. Lists use:

```json
{
  "data": [ ... ],
  "nextCursor": "eyJpZCI6..." 
}
```

No envelope for single resources keeps the contract simple; errors always use the error envelope below.

### 1.2 Error envelope

```json
{
  "error": {
    "code": "CONFIGURATION_INVALID",
    "message": "One or more selected options are not compatible.",
    "details": [{ "field": "selections.storage", "reason": "REQUIRES_WIDTH_1600" }],
    "requestId": "req_01J..."
  }
}
```

Rules: no stack traces, no SQL, no provider messages, no secrets. `message` is safe to display; `details` is optional and machine-readable.

### 1.3 Error codes

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Malformed body/query |
| 400 | `CONFIGURATION_INVALID` | Rule or dimension violation |
| 401 | `UNAUTHENTICATED` | Missing/expired session |
| 403 | `FORBIDDEN` | Authenticated but not allowed |
| 404 | `NOT_FOUND` | Resource missing or not visible to caller |
| 409 | `CONFLICT` | Duplicate idempotency key or state conflict |
| 422 | `UNPROCESSABLE` | Semantically invalid but well-formed |
| 501 | `NOT_IMPLEMENTED` | Endpoint or feature not available in this build |
| 429 | `RATE_LIMITED` | Limit exceeded; includes `Retry-After` |
| 502 | `PROVIDER_ERROR` | Groq/upstream failure (agent only) |
| 503 | `SERVICE_WAKING` | Cold start / DB resuming (optional hint) |
| 503 | `SERVICE_UNAVAILABLE` | Feature disabled or a required dependency is unconfigured |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

---

## 2. Authentication

Better Auth is mounted in Express under `/api/v1/auth/*` and reached through the proxy.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/auth/sign-up/email` | Register a customer |
| POST | `/api/v1/auth/sign-in/email` | Sign in |
| POST | `/api/v1/auth/sign-out` | Sign out (also deletes the session row) |
| GET | `/api/v1/auth/get-session` | Current session + role |
| POST | `/api/v1/auth/forget-password` | P1 — reset request |
| POST | `/api/v1/auth/reset-password` | P1 — reset with token |

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/me` | Profile, workspace, and role | Session |
| GET | `/api/v1/admin/overview` | Workspace counters | Admin |

Rules:

- Public sign-up always creates `CUSTOMER`: the account is attached to the demo workspace with a `CUSTOMER` membership.
- Email verification is **P1**; the MVP accepts unverified email but never exposes another user's data.
- Session cookies are set by the API and pass through the proxy unchanged: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production.
- `GET /api/v1/auth/get-session` returns `{ user: { id, name, email, role }, session: { id, expiresAt } }` or `null`. The role comes from workspace membership, not from `User`.
- The `sign-in` response is Better Auth's own payload (`{ token, user }`) and does **not** include the role; read `/api/v1/me` after signing in.
- Protected routes return `401 UNAUTHENTICATED` without a session and `403 FORBIDDEN` when a signed-in customer calls an admin route.
- Requests whose `Origin` is not in the allowlist are rejected with `403` before credentials are checked.
- `GET /api/v1/admin/overview` returns `{ products, publishedProducts, designs, quoteRequests, openQuoteRequests, customers }`, scoped to the caller's workspace.

---

## 3. Public Catalogue

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/products` | List published products (`?category=&limit=&cursor=`) | Public |
| GET | `/api/v1/products/:slug` | Product detail + public configuration schema | Public |
| GET | `/api/v1/products/:id/assets` | Approved media and model metadata | Public |

`GET /api/v1/products` returns `{ data, nextCursor }` for the demo workspace, and only `PUBLISHED` rows appear:

```json
{
  "data": [
    {
      "id": "0d1f…",
      "slug": "executive-desk",
      "name": "Executive Desk",
      "category": "desks",
      "basePrice": { "currency": "PKR", "amountMinor": 12000000 },
      "imageUrl": "/fallback/executive-desk.svg"
    }
  ],
  "nextCursor": null
}
```

- `category` matches the stored taxonomy (`desks`, `chairs`, `storage`, `tables`). An unknown or empty category returns `200` with an empty `data` array, never an error.
- `limit` defaults to `20` and is capped at `100`.
- `cursor` is the opaque `nextCursor` from the previous page. A malformed, unknown, or expired cursor returns `400 VALIDATION_ERROR`; it is not a product id.
- Ordering is `createdAt asc, id asc`, so pagination and the seeded catalogue stay stable across requests.
- `imageUrl` is the primary image asset, or `null` when a product has none yet.
- Responses send `Cache-Control: public, max-age=60, stale-while-revalidate=300`. Reads need no session, and a stray cookie never changes the payload.

`GET /api/v1/products/:slug` returns the schema the configurator needs, including option groups, options, the active schema version, and optional dimension limits where the asset supports scaling. It must not expose draft products, internal rule JSON beyond what the UI needs, or admin-only fields.

```json
{
  "id": "8f1c…",
  "slug": "executive-desk",
  "name": "Executive Desk",
  "category": "desks",
  "basePrice": { "currency": "PKR", "amountMinor": 12000000 },
  "schemaVersion": 1,
  "images": [{ "url": "https://i.ibb.co/…", "alt": "Executive desk" }],
  "model": { "url": "/models/executive-desk.glb", "license": "CC-BY 3.0" },
  "optionGroups": [
    {
      "key": "finish",
      "label": "Finish",
      "required": true,
      "options": [
        { "id": "…", "key": "walnut", "label": "Walnut", "priceAdjustment": { "currency": "PKR", "amountMinor": 1800000 } }
      ]
    }
  ]
}
```

- Only `PUBLISHED` products resolve. An unknown slug, a draft row, or an archived row returns `404 NOT_FOUND` with the shared error envelope.
- `imageUrl` repeats the first gallery image so cards and detail pages agree; it is `null` only when no `IMAGE` asset exists.
- `images` are ordered by the asset sort order; `alt` falls back to the product name when the asset has no alt text.
- `model` is `null` for image-only pieces. When present it carries the licence and the CC-BY attribution string so the UI can show it.
- `optionGroups` are ordered and contain **active** options only. A group whose options are all inactive is omitted, because it could not be configured.
- `priceAdjustment` is a signed PKR amount in integer paisa: it may be negative. `basePrice` stays non-negative.

The seeded desk exposes `finish`, `hardware`, and `storage`. It has no `dimensions` block because the GLB is fixed-size; dimension fields remain optional in the contract for future scalable products.

---

## 4. Configuration and Pricing

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/api/v1/configurations/validate` | Validate a proposed configuration | Public, rate-limited |
| POST | `/api/v1/pricing/estimate` | Authoritative estimate | Public, rate-limited |

### 4.1 Validate

```http
POST /api/v1/configurations/validate
Content-Type: application/json

{
  "productId": "8f1c…",
  "schemaVersion": 1,
  "configuration": {
    "selections": { "finish": "walnut", "hardware": "brass", "storage": "seven_drawers" }
  }
}
```

Valid response:

```json
{
  "valid": true,
  "normalized": { "…": "…" },
  "violations": []
}
```

Invalid response (`400`):

```json
{
  "valid": false,
  "violations": [
    { "group": "hardware", "code": "REQUIRED_GROUP_MISSING" }
  ]
}
```

### 4.2 Estimate

```http
POST /api/v1/pricing/estimate

{ "productId": "8f1c…", "schemaVersion": 1, "configuration": { … } }
```

```json
{
  "currency": "PKR",
  "basePriceMinor": 12000000,
  "adjustments": [
    { "label": "Wood finish: Walnut", "amountMinor": 1800000 },
    { "label": "Storage: Seven drawers", "amountMinor": 2400000 }
  ],
  "totalMinor": 16200000,
  "pricedAt": "2026-12-20T10:15:00.000Z",
  "priceRuleVersion": 1
}
```

The estimate endpoint validates first. It never accepts a client-supplied price, discount, or total.

Implementation notes for validate (Day 8):

- `200` returns `{ valid: true, normalized, violations: [] }`. `normalized` follows catalogue group order and drops nothing, because only known groups survive.
- `400` returns the same shape with `valid: false` and at least one violation; each violation carries a stable `code` (`REQUIRED_GROUP_MISSING`, `UNKNOWN_GROUP`, `OPTION_NOT_AVAILABLE`, `SCHEMA_VERSION_MISMATCH`, `INCOMPATIBLE_COMBINATION`, `DIMENSION_OUT_OF_RANGE`), the offending `group`/`option` when known, and a displayable `message`.
- A missing or unpublished product returns `404 NOT_FOUND` with the error envelope; a malformed body returns `400 VALIDATION_ERROR`.
- Active `CompatibilityRule` rows are evaluated using the declarative format in `docs/DATA_MODEL.md` §6; malformed rule JSON is logged and skipped rather than blocking customers.
- The endpoint is public and rate-limited per client. Successful responses do not include prices.

Implementation notes for estimate (Day 9):

- `200` returns `{ currency, basePriceMinor, adjustments, totalMinor, pricedAt, priceRuleVersion }`. Every amount is integer paisa and `totalMinor = basePriceMinor + sum(adjustments)`.
- Adjustments are the selected options whose `priceAdjustmentMinor` is non-zero, labelled `<group label>: <option label>` in catalogue group order. Zero adjustments are omitted and amounts are signed (a cheaper option subtracts).
- The client never supplies money: request fields such as `totalMinor` or `discountMinor` are stripped by the request schema.
- `400` returns `{ valid: false, violations }` - the same shape as validate - when the configuration cannot be priced; no price is included. Malformed bodies use the `VALIDATION_ERROR` envelope.
- An unknown or unpublished product is `404 NOT_FOUND`; a product with no active `base_plus_options` price rule is `409 CONFLICT`.
- When several rules are active the highest version wins; its version is echoed as `priceRuleVersion` and is what snapshots retain.
- The endpoint is public, rate-limited, and marked `Cache-Control: no-store`.

---

## 5. Customer Designs

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/me/designs` | List own designs | Customer |
| POST | `/api/v1/me/designs` | Save a design snapshot | Customer |
| GET | `/api/v1/me/designs/:id` | Get owned design + snapshots | Owner |
| PATCH | `/api/v1/me/designs/:id` | Rename (P1) | Owner |
| DELETE | `/api/v1/me/designs/:id` | Delete (P1) | Owner |
| POST | `/api/v1/me/designs/:id/share-links` | Create share link (P1) | Owner |
| DELETE | `/api/v1/me/share-links/:id` | Revoke share link (P1) | Owner |
| GET | `/api/v1/shared-designs/:token` | Read shared snapshot (P1) | Token-limited |

### 5.1 Save a design

```http
POST /api/v1/me/designs

{
  "productId": "8f1c…",
  "name": "Study desk",
  "schemaVersion": 1,
  "configuration": { "selections": { "finish": "walnut", "hardware": "brass", "storage": "seven_drawers" } }
}
```

Server behavior: validate → price → insert `Design` + `DesignSnapshot` in one transaction → return both IDs. The snapshot stores configuration **and** price breakdown.

```json
{
  "designId": "…",
  "snapshotId": "…",
  "price": { "currency": "PKR", "totalMinor": 16200000 }
}
```

Implementation notes for designs (Day 10):

- `POST` returns `201` with both ids and the price. The configuration is validated and priced again on the server; the snapshot stores the normalized configuration, the full price breakdown, and the price-rule version (see `docs/DATA_MODEL.md` §7).
- An invalid configuration returns `400 { valid: false, violations }` (the validate shape) and persists nothing. Malformed bodies use the `VALIDATION_ERROR` envelope; unknown or unpublished products are `404 NOT_FOUND`.
- `GET /api/v1/me/designs` lists only the caller's designs, newest first, with `?limit=&cursor=` (opaque id cursor, `nextCursor` in the response). Each summary carries `productSlug` so the account area can link back into the studio.
- `GET /api/v1/me/designs/:id` returns the design with its immutable snapshots (newest first). Another customer's design returns `404 NOT_FOUND`, exactly like a missing one, so ids cannot be probed.
- All three routes require a session (`401 UNAUTHENTICATED` without one).

---

## 6. Quote Requests

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/api/v1/quotes` | Create quote request | Customer |
| GET | `/api/v1/me/quotes` | List own quotes | Customer |
| GET | `/api/v1/me/quotes/:id` | Get own quote | Owner |

```http
POST /api/v1/quotes
Idempotency-Key: 7d1f4c2e-…

{
  "snapshotId": "…",
  "contact": {
    "fullName": "Ayesha Khan",
    "phone": "+92 300 1234567",
    "city": "Lahore",
    "email": "ayesha@example.com"
  },
  "notes": "Please confirm delivery time."
}
```

Rules:

- `Idempotency-Key` is required; replaying the same key returns the original quote (`200`, not a duplicate).
- The referenced snapshot must belong to the caller.
- The quote stores a copy of the contact and a reference to the frozen snapshot; later catalogue changes do not alter it.
- Response includes `reference` (for example `FG-2026-0001`) and `status: "SUBMITTED"`.
- No email is sent in the MVP; confirmation is in-app.

Implementation notes for quotes (Day 11):

- `Idempotency-Key` is required on `POST /api/v1/quotes` (missing, blank or malformed header → `400 VALIDATION_ERROR`). Keys are scoped per customer (`<userId>:<key>` is stored), so one customer's key can never replay or collide with another customer's quote. The first success returns `201`; every replay from the same customer returns `200` with the original quote, even if the body changed.
- `snapshotId` must belong to the caller's design in the caller's workspace. Unknown ids and other customers' snapshots are both `404 NOT_FOUND` and persist nothing; malformed ids are `400 VALIDATION_ERROR`.
- References are allocated per UTC year from the highest existing sequence (`FG-2026-0003`); a concurrent collision on the unique index retries with the fresh maximum. Creation writes the `QuoteRequest` and its first `QuoteStatusHistory` row (`SUBMITTED`) in one transaction.
- `GET /api/v1/me/quotes` returns only the caller's quotes, newest first, cursor-paginated (`?limit=&cursor=`), with `reference`, `status`, product and the frozen `totalMinor` - no contact details in the summary.
- `GET /api/v1/me/quotes/:id` adds the contact copy, `notes`, the frozen estimate breakdown (`price`) and `statusHistory` (oldest first: `fromStatus`, `toStatus`, `note`, `createdAt`; internal actor ids are never exposed). Another customer's quote is `404 NOT_FOUND`.
- All three routes require a session; `POST /quotes` is rate-limited.

---

## 7. AI Agent

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/agent/conversations` | List own recent conversations (`?productId=&limit=`, limit 1-20, default 5) | Guest/customer, own only |
| POST | `/api/v1/agent/conversations` | Create conversation (`{ productId? }`, published product only) | Guest/customer, rate-limited |
| GET | `/api/v1/agent/conversations/:id` | Read own conversation with messages and previews | Owner |
| POST | `/api/v1/agent/conversations/:id/messages` | Send message, run agent (`{ message }`, 1-2000 chars) | Owner, rate-limited, one active run |
| DELETE | `/api/v1/agent/conversations/:id` | Delete own conversation and its history | Owner |
| POST | `/api/v1/agent/runs/:id/cancel` | Cancel a running run | Owner |

Creating a conversation returns `201 { id, productId, createdAt }`; unknown fields or a malformed `productId` are `400 VALIDATION_ERROR`, and an unpublished or missing product is `404 NOT_FOUND`. Listing returns `{ data: [{ id, productId, createdAt, messageCount, lastMessageAt }] }` newest first, scoped to the caller's `userId` + workspace or valid guest-cookie tokens, optionally filtered by `productId`; summaries contain no message content and `lastMessageAt` is `null` until the first message. Reading a conversation returns `{ id, productId, createdAt, messages: [{ id, role, content, proposal, preview, createdAt }] }` oldest first; `proposal` and `preview` are `null` unless the message stored a validated preview. Deleting returns `204` with no body, removes the conversation (messages, runs, and tool calls cascade), and drops the guest cookie token when a guest deletes; missing or foreign ids are `404 NOT_FOUND`. Cancelling returns `{ id, status: "CANCELLED" }`, or `409 CONFLICT` when the run is no longer running. Sending a message while another run is still active in the conversation is `409 CONFLICT`; a stale `RUNNING` row older than the turn timeout plus 30 s is retired as `FAILED`/`STALE_RUN` so a crashed process cannot wedge a conversation.

```http
POST /api/v1/agent/conversations/:id/messages

{ "message": "I need a walnut desk under PKR 170,000 with storage." }
```

```json
{
  "runId": "…",
  "status": "COMPLETED",
  "message": "I found a walnut desk configuration that fits your budget.",
  "proposal": {
    "productId": "44444444-4444-4444-8444-444444444444",
    "schemaVersion": 1,
    "configuration": { "selections": { "finish": "walnut", "hardware": "brass", "storage": "seven_drawers" } },
    "estimatedTotalMinor": 16200000,
    "currency": "PKR",
    "requiresUserApproval": true
  },
  "preview": {
    "productId": "44444444-4444-4444-8444-444444444444",
    "productName": "Executive Desk",
    "productSlug": "executive-desk",
    "schemaVersion": 1,
    "configuration": { "selections": { "finish": "walnut", "hardware": "brass", "storage": "seven_drawers" } },
    "selections": [
      { "group": "finish", "groupLabel": "Wood finish", "option": "walnut", "optionLabel": "Walnut", "priceAdjustmentMinor": 1800000 }
    ],
    "estimate": { "currency": "PKR", "basePriceMinor": 12000000, "adjustments": [], "totalMinor": 16200000, "pricedAt": "…", "priceRuleVersion": 1 },
    "requiresUserApproval": true
  },
  "toolCalls": [
    { "tool": "search_products", "status": "ok", "durationMs": 42 }
  ],
  "estimate": { "currency": "PKR", "totalMinor": 16200000, "…": "…" }
}
```

`status` is `COMPLETED` or `LIMIT_REACHED` for a `200`. `LIMIT_REACHED` covers the 6-tool-call cap, the 2-retry invalid/denied budget, and the 30 s turn timeout, and still returns a safe assistant message. A cancelled run returns `200` with `status: "CANCELLED"` and no proposal. `estimate` is present only when `preview` is present. Tool call `status` is `ok`, `error`, or `denied`; raw arguments are never returned or stored (`AgentToolCall.inputHash` only).

Rules:

- The proposal is **not** applied server-side and carries `requiresUserApproval: true`. The web studio panel (`apps/web/components/studio/agent-panel.tsx`) creates the conversation lazily on first send, renders the preview read-only, and only updates the studio after an explicit **Apply configuration** click; that click re-validates and re-prices through `POST /api/v1/pricing/estimate` and never calls a design or quote write endpoint. Previews for another product or schema version cannot be applied.
- History in the panel: on mount it loads up to 5 conversations for the current product into a collapsed **Earlier conversations** section. **Open** restores the messages, preview card, and conversation id (continuing reuses that id), **New conversation** clears the panel but keeps the list, and **Delete** requires an inline confirmation and calls `DELETE`. Restoring a proposal never applies it. List/detail/delete failures stay local to the history section and never disable the manual configurator.
- Guest conversations use a signed guest cookie (`fg_agent_guest`, HMAC-SHA256, `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/agent`, `Secure` in production) holding up to 8 conversation tokens. Guests without the matching token, other customers, and admins all receive `404 NOT_FOUND` for someone else's conversation or run.
- Limits: 6 tool calls per turn, 2 retries after invalid/denied tool requests, 30 s turn timeout (`AGENT_TURN_TIMEOUT_MS`, with a 20 s `AGENT_TIMEOUT_MS` per provider call), last 12 messages of history, one active run per conversation.
- Rate limits: agent create/message routes allow signed-in customers 10 requests per 5-minute window (`AGENT_RATE_LIMIT_MAX`, `AGENT_RATE_LIMIT_WINDOW_MS`) and guests 20 requests per 5-minute window per IP (`AGENT_RATE_LIMIT_IP_MAX`). Buckets are separate from the public limiter and in-memory per process. Exceeding a window returns `429 RATE_LIMITED` with `RateLimit-*`, `Retry-After`, and the safe "assistant is busy" message, before any run or message is stored.
- Only the six read-only tools are offered; a write or unknown tool name is denied with `TOOL_NOT_ALLOWED` and logged. Tool errors use stable codes (`INVALID_ARGUMENTS`, `PRODUCT_NOT_FOUND`, `PRICING_UNAVAILABLE`, `OPTION_NOT_AVAILABLE`, `TOOL_FAILED`). `search_products` splits `query` into terms, each matching product text or an active option label/key (so option names such as "walnut" find the products offering them); results stay workspace-scoped and published-only.
- Provider failure returns `502 PROVIDER_ERROR` with a safe message (failed run persisted, no assistant message); a missing/disabled provider returns `503 SERVICE_UNAVAILABLE` without creating a run. The manual configurator is unaffected.
- SSE streaming is optional; a JSON response is acceptable for the MVP.

---

## 8. Admin

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/admin/products` | List managed products | Admin |
| POST | `/api/v1/admin/products` | Create product (starts `DRAFT` with a v1 `base_plus_options` price rule) | Admin |
| PATCH | `/api/v1/admin/products/:id` | Update details, base price, image URL, or status (`DRAFT`/`PUBLISHED`/`ARCHIVED`) | Admin |
| POST | `/api/v1/admin/products/:id/publish` | Idempotently publish a product | Admin |
| POST | `/api/v1/admin/products/:id/option-groups` | Create an option group | Admin |
| PATCH | `/api/v1/admin/option-groups/:id` | Update an option group's label/required flag | Admin |
| POST | `/api/v1/admin/option-groups/:id/options` | Create an option with a signed paisa adjustment | Admin |
| PATCH | `/api/v1/admin/options/:id` | Update an option's label, adjustment, or active flag | Admin |
| GET | `/api/v1/admin/quotes` | List quotes (`?status=&limit=&cursor=`; summaries include customer name/email) | Admin |
| GET | `/api/v1/admin/quotes/:id` | Inspect quote (contact, notes, frozen price, status history) | Admin |
| PATCH | `/api/v1/admin/quotes/:id/status` | Change status (`{ status, note? }`) | Admin |
| GET | `/api/v1/admin/analytics/summary` | Basic metrics (`quotesByStatus`, `openQuotes`, `quotesLast7Days`, `designs`, `products`, `publishedProducts`, `customers`) | Admin |

Admin writes require `role === "ADMIN"` from the database, not from the request. Every admin write records an `AuditLog` entry in the same transaction (`product.create`, `product.update`, `product.publish`, `product.unpublish`, `product.archive`, `option_group.create`, `option_group.update`, `option.create`, `option.update`, `quote.status_change`). Image URLs are validated against the ImgBB allowlist (`https://i.ibb.co/<id>/<file>`) or bundled `/fallback/<slug>.svg` paths.

Changing a product's base price bumps the active `base_plus_options` rule to a new version and rewrites its definition. Option adjustments are signed integer paisa; an adjustment that could drive the worst-case total (`base + sum of active negative adjustments`) below zero returns `400 VALIDATION_ERROR`. Duplicate product slugs, group keys, or option keys return `409 CONFLICT`.

Status transition rules (`QUOTE_TRANSITIONS`): `SUBMITTED → UNDER_REVIEW | CLOSED`; `UNDER_REVIEW → QUOTED | DECLINED | CLOSED`; `QUOTED → ACCEPTED | DECLINED | CLOSED`; `ACCEPTED → CLOSED`; `DECLINED → CLOSED`; `CLOSED` is terminal. Invalid transitions return `409 CONFLICT` and write nothing; valid ones update the quote, append a `QuoteStatusHistory` row, and write the audit entry in one transaction. Quote price snapshots stay frozen when catalogue prices change later.

---

## 9. Health

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/health` | `{ status, db, version, uptimeSeconds, checkedInMs }` |

Returns `200` when the API can reach the database, `503` otherwise. `status` is `ok` or `degraded`; `db` is `up`, `down`, or `unconfigured`. No secrets or connection strings in the body.

---

## 10. Authorization Matrix

| Resource | Guest | Customer | Admin |
|---|---|---|---|
| Published products | Read | Read | Read |
| Validate / estimate | Yes (rate-limited) | Yes | Yes |
| Own designs | — | CRUD (P0: create/read) | — |
| Own quotes | — | Create/read | — |
| All quotes | — | — | Read/update status |
| Product management | — | — | Create/update/publish |
| Agent conversation | Guest session | Own | Own |
| Audit log | — | — | Read (future) |

Every rule is enforced server-side. Hiding a button is never authorization.

---

## 11. Contract and Testing

- Zod schemas live in `packages/contracts` and are imported by both apps.
- The API returns typed DTOs inferred from those schemas.
- Supertest covers: happy path, validation failure, unauthenticated, forbidden (IDOR), rate limit, idempotent replay.
- Contract changes require updating the SRS and this document together.

## 12. API Checklist

- [ ] Every endpoint validates body, params, and query.
- [ ] Every protected endpoint verifies the session server-side.
- [ ] Every owner-scoped query includes `userId`/`workspaceId`.
- [ ] Money is returned only in paisa + currency, never floats.
- [ ] Errors use stable codes and a request ID.
- [ ] Quote creation is idempotent.
- [ ] Rate limits exist on public validate/estimate and agent endpoints.
- [ ] No secrets or stack traces in responses.
