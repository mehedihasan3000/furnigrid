# FurniGrid — Architecture

**Version:** 1.0
**Status:** Baseline for the free-tier evaluation MVP
**Source of truth:** [`FurniGrid_SRS.md`](../FurniGrid_SRS.md) (v1.1)

---

## 1. Architectural Goals

1. **Server is authoritative.** Prices, validation, ownership, and role checks happen in the Express API — never in React.
2. **$0 operating cost.** Every component has a no-card free tier.
3. **First-party auth.** The browser only talks to the web origin; the API is reached through a same-origin proxy.
4. **AI is bounded.** The agent can read and propose; only the user can apply, save, or submit.
5. **Degrade gracefully.** No 3D, no AI, or a cold API must never produce a dead end.

---

## 2. Deployment Topology

```mermaid
flowchart TB
    subgraph Browser
        UI[Next.js App Router UI]
        R3F[React Three Fiber Configurator]
    end

    UI -->|HTTPS| VERCEL[Vercel Hobby — Next.js]
    R3F -->|static fetch| CDN[Vercel CDN — /models/*.glb]
    UI -.->|image URLs| IMGBB[ImgBB Free]

    VERCEL -->|/api/v1/* rewrite| RENDER[Render Free — Express API]
    RENDER --> AUTH[Better Auth]
    RENDER --> DB[(Neon Free PostgreSQL)]
    RENDER --> PRICE[Validation + Pricing Services]
    RENDER --> AGENT[Agent Orchestrator]
    AGENT --> TOOLS[6 allowlisted read-only tools]
    TOOLS --> PRICE
    TOOLS --> DB
    AGENT --> PROVIDER[ModelProvider adapter]
    PROVIDER --> GROQ[Groq API — free tier]
    PROVIDER --> MOCK[MockProvider — tests/local]
```

| Layer | Service | Free-tier limit that shapes the design |
|---|---|---|
| Web | Vercel Hobby | 100 GB bandwidth/mo; no commercial use; serverless function limits |
| API | Render Free (Singapore) | Spins down after ~15 min idle, ~1 min cold start; 512 MB RAM; ephemeral disk |
| DB | Neon Free (Singapore) | ~1 GB storage, 100 CU-hours/mo, scale-to-zero after ~5 min |
| Images | ImgBB Free | Image hosting only — never store GLB files here |
| 3D | Static files on Vercel CDN | Keep the hero GLB small (target < 5 MB, ideally < 2 MB) |
| AI | Groq free tier | Rate limits per model; must fail gracefully |

> Render Free Postgres is **not** used: its free database expires after 30 days. Neon Free is the database.

---

## 3. Request Flows

### 3.1 Public page load

```text
Browser → Vercel edge (HTML/RSC) → Render API (GET /api/v1/products)
        → Neon (indexed query) → response → Vercel cache/stream
```

The homepage must not block on the API or the 3D bundle. Product data is fetched server-side where practical; the configurator bundle is lazy-loaded.

### 3.2 Authenticated write (save design)

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Next.js (Vercel)
    participant A as Express API (Render)
    participant D as Neon
    B->>W: POST /api/v1/me/designs (cookie)
    W->>A: proxy with cookie + X-Forwarded-*
    A->>A: verify session, validate body (Zod)
    A->>D: BEGIN; insert Design + DesignSnapshot; COMMIT
    A-->>W: 201 { designId, snapshotId, price }
    W-->>B: 201 (same-origin response, cookie preserved)
```

### 3.3 Agent run

```text
POST /api/v1/agent/conversations/:id/messages
  → rate limit + ownership check
  → load conversation window + product schema
  → ModelProvider (Groq) with 6 tool definitions
  → loop: tool call → authorize → execute → sanitize → return result
  → stop on answer, cap (6 calls), timeout, or cancel
  → persist AgentRun + AgentToolCall (sanitized)
  → return message + optional structured proposal (not applied)
```

The proposal is applied only when the user clicks **Preview/Apply**, which writes to local configurator state. Saving and quoting remain separate explicit API calls.

---

## 4. Stack

Pin exact versions in `package.json`; the versions below are the intended baseline and must be verified at install time.

| Concern | Choice | Notes |
|---|---|---|
| Runtime | Node 24 LTS | Same major locally, on Render, and in Vercel build |
| Package manager | pnpm workspaces | One lockfile, workspace protocol |
| Language | TypeScript (strict) | Shared types via `packages/contracts` |
| Web | Next.js 16 App Router, React 19 | Vercel Hobby |
| Styling | Tailwind CSS 4 | CSS-first config |
| Animation | Motion for React | Respect `prefers-reduced-motion` |
| 3D | three, @react-three/fiber v9, @react-three/drei | Lazy-loaded client component only |
| Client state | Zustand (configurator), TanStack Query (server state) | No global store for server data |
| API | Express 5 | Render Free |
| Validation | Zod 4 | Shared schemas in `packages/contracts` |
| ORM | Prisma 7.10.1 (pinned) | `latest` resolves to an 8.x RC — do not use it |
| DB | Neon Free PostgreSQL 16/17 | Singapore |
| Auth | Better Auth (Prisma adapter) | Mounted at `/api/v1/auth/*` |
| Logging | Pino | Structured, redacted |
| AI | Groq via `ModelProvider` | OpenAI-compatible chat completions |
| Tests | Vitest, Supertest, Playwright | Unit, API, E2E |
| Images | ImgBB | URLs only, validated |
| CI | None required | Local `pnpm check` before deploy |

Rationale for the unusual pins: Prisma 8 is a release candidate at the time of writing, and R3F v9 is the React 19-compatible line. Do not adopt alpha renderer builds.

**Runtime note:** the API runs through `tsx` in development and on Render (`tsx src/index.ts`), with `tsc --noEmit` as the type gate. This avoids a separate bundling step for Prisma's generated client. The web app is compiled normally by Next.js.

---

## 5. Repository Layout

```text
furnigrid/
├─ apps/
│  ├─ web/                    # Next.js (Vercel)
│  │  ├─ app/                 # home, (public), studio, account, admin
│  │  ├─ components/
│  │  ├─ lib/
│  │  ├─ public/models/       # free-license GLB/glTF
│  │  └─ next.config.ts       # /api/v1/* rewrite to the API
│  └─ api/                    # Express (Render)
│     └─ src/
│        ├─ routes/
│        ├─ services/         # pricing, validation, agent
│        ├─ middleware/       # auth, rate limit, errors
│        └─ providers/        # groq, mock
├─ packages/
│  ├─ contracts/              # Zod schemas + DTO types
│  └─ database/               # Prisma schema, migrations, seed
├─ docs/
├─ FurniGrid_SRS.md
├─ .env.example
├─ package.json
└─ pnpm-workspace.yaml
```

Boundaries: `web` never imports Prisma; `api` never imports React; both import `contracts`.

---

## 6. Authentication and Session Design

- Better Auth runs **inside Express**, not Next.js. This keeps one session authority.
- It is mounted at `app.all(/^\/api\/v1\/auth(?:\/.*)?$/)` **before** `express.json()`, because it parses the raw body itself.
- `baseURL` is `BETTER_AUTH_URL`, the public web origin; `basePath` is `/api/v1/auth`, so every auth route also travels through the same-origin proxy.
- `trustedOrigins` is derived from `WEB_ORIGIN` (plus the loopback alias in development). A request from any other `Origin` is rejected with 403 before credentials are checked.
- The session cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` only in production. `SameSite=Lax` is a second layer, not the only CSRF defence.
- Better Auth's default id generator is replaced with `randomUUID()` because `User.id` is a Postgres `uuid` column.
- **Role lives on `Membership`, never on `User`.** A `customSession` plugin resolves it for `/api/v1/auth/get-session`; the `requireSession` middleware resolves it once per request for every other route. A missing membership is treated as `CUSTOMER`, never `ADMIN`.
- The sign-in response is Better Auth's own payload and does not carry a role. The web app reads the role from `/api/v1/me` (or `get-session`) after signing in.
- Every protected handler composes `requireSession`, optionally followed by `requireAdmin`. Handlers read the resolved context through `authContext(req)`.
- Admin users are created by seed only; public sign-up always provisions a `CUSTOMER` membership in the demo workspace.
- Sign-out deletes the session row server-side as well as clearing the cookie.

### Proxy implementation

A Next.js rewrite is enough: it forwards the method, body, `cookie`, `origin` and `x-forwarded-*` headers, and returns `set-cookie` untouched. A route handler would add code without adding behaviour.

```ts
// apps/web/next.config.ts
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` }];
  },
};
```

### Middleware composition

```ts
// apps/api/src/routes/admin.ts
adminRouter.get("/admin/overview", requireSession, requireAdmin, async (req, res) => {
  const { workspace } = authContext(req);
  // ...
});
```

`requireSession` returns `401 UNAUTHENTICATED`; `requireAdmin` returns `403 FORBIDDEN` for a signed-in customer. The distinction is tested by `pnpm auth:verify`.

---

## 7. Configuration and Pricing Design

```text
Product schema (versioned)
  ├─ OptionGroups → Options (priceAdjustmentMinor in paisa)
  ├─ CompatibilityRules (declarative JSON, versioned)
  └─ PriceRules (base + additive adjustments, versioned)

validate(configuration) → { valid, violations[], normalizedConfiguration }
estimate(validatedConfiguration) → { currency: "PKR", totalMinor, breakdown[] }
```

Rules:

- All money is integer **paisa** (`1 PKR = 100 paisa`); display divides by 100 with `Intl.NumberFormat("en-PK")`.
- No floating point for money. Percentages are applied with integer math and explicit rounding.
- The server ignores any price sent by the client.
- The snapshot stores the configuration **and** the price breakdown so history never changes.
- Schema versions are stored with the snapshot; old snapshots render from their stored JSON.

---

## 8. Asset Strategy

| Asset | Where | How |
|---|---|---|
| Product photos, fallback images | ImgBB | HTTPS URLs stored in `ProductAsset.url`; validated host `i.ibb.co` |
| Hero GLB/glTF | `apps/web/public/models/` | Served by Vercel CDN; hashed filename; preload only on studio route |
| Textures | Embedded in GLB or alongside | Keep total under ~5 MB; prefer KTX2/WebP where tooling allows |
| License metadata | `ProductAsset.metadata` + `docs/3D_ASSET_PLAN.md` | Author, source URL, license, date, modifications |

Never store binary assets in PostgreSQL. Never upload user files in the MVP.

---

## 9. Resilience

| Failure | Behavior |
|---|---|
| Render cold start | Client shows "waking the studio" state; retries with backoff; no false success |
| Neon suspended | First query slower; connection retry once; loading state |
| Groq 429 / timeout | Agent shows retry + "use manual configurator"; manual flow unaffected |
| GLB fails to load | Error card + ImgBB fallback image + option summary |
| WebGL unavailable | 2D image with selectable options and price |
| ImgBB image 404 | `onError` falls back to a bundled local placeholder |

Health endpoint: `GET /api/v1/health` returns `{ status, db, version }` without leaking internals.

---

## 10. Observability

- Every request gets a `requestId` (header `x-request-id` or generated) returned in errors.
- Pino logs JSON: `requestId`, `route`, `status`, `durationMs`, `userId` (id only), `agentRunId` (when applicable).
- Redact: `authorization`, `cookie`, `password`, `GROQ_API_KEY`, `DATABASE_URL`, `BETTER_AUTH_SECRET`.
- First-party analytics events are written to the app's own table or log stream — no paid analytics.
- Audit log records admin price/product changes, quote status changes, design save/delete, and agent tool metadata.

---

## 11. Environment Variables

Names only; values live in platform dashboards, never in git.

| Variable | Used by | Purpose |
|---|---|---|
| `DATABASE_URL` | API | Neon pooled connection string |
| `DIRECT_URL` | API (migrations) | Neon direct connection |
| `BETTER_AUTH_SECRET` | API | Session signing |
| `BETTER_AUTH_URL` | API | Public web origin |
| `API_ORIGIN` | Web | Render API base URL for the proxy |
| `GROQ_API_KEY` | API | Server-side only |
| `GROQ_MODEL` | API | Groq model; default `openai/gpt-oss-120b` |
| `AI_PROVIDER` | API | `groq` or `mock` |
| `IMGBB_HOST_ALLOWLIST` | API | Defaults to `i.ibb.co` |
| `RATE_LIMIT_*` | API | Tunable limits |
| `NODE_ENV` | Both | Standard |

`apps/web` must never receive `GROQ_API_KEY` or `DATABASE_URL`.

---

## 12. Architecture Decision Records (summary)

| ID | Decision | Reason |
|---|---|---|
| ADR-001 | Next.js proxy for `/api/v1` | First-party cookies, single origin, simpler CORS |
| ADR-002 | Better Auth in Express | One session authority; framework-independent |
| ADR-003 | Neon over Render Postgres | Render free DB expires after 30 days |
| ADR-004 | Static GLB on Vercel CDN | No paid object storage; model is build-time content |
| ADR-005 | ImgBB for images | Free, no card, URL-only integration |
| ADR-006 | Groq + MockProvider | Free tier; deterministic tests without network |
| ADR-007 | Integer paisa, PKR only | Correct money math; no FX complexity |
| ADR-008 | Versioned JSON snapshots | History stays stable when catalogue changes |
| ADR-009 | No P1 before P0 | Protect the 21-day schedule |

---

## 13. Explicit Non-Goals

- Microservices, queues, background workers.
- Redis or a separate cache tier.
- Multi-region or high availability.
- Native mobile apps.
- User file uploads.
- Real-time collaboration.
