# FurniGrid

A Pakistan-first furniture configurator: browse a seeded catalogue, configure any piece in 3D, get a server-priced PKR estimate, save designs, and submit quote requests for admin review. Built as a TypeScript pnpm monorepo and deployed entirely on free tiers.

- **Live demo:** <https://furnigrid.vercel.app>
- **API:** <https://furnigrid-api.onrender.com>
- **Source:** <https://github.com/mehedihasan3000/furnigrid>

## What is in the app

- **Catalogue and product pages** — 15 seeded furniture pieces with PKR starting prices, filters, search, and pagination.
- **3D studio** — React Three Fiber configurator with material and dimension options, on-demand rendering, a 2D fallback when WebGL or the model is unavailable, and a server-authoritative price breakdown in integer paisa.
- **Saved designs and quotes** — customers save frozen configuration snapshots, reopen them, submit quote requests with idempotency-key replay, and track status history.
- **Accounts and admin** — email/password auth via Better Auth, public CUSTOMER-only registration, role-gated admin for catalogue, pricing, and quote review.
- **AI assistant** — bounded read-only agent (Groq or offline `MockProvider`) that searches products and proposes configurations; only the user can apply, save, or submit.
- **Free-tier resilience** — same-origin API proxy, cold-start wake banner with automatic refresh, rate limiting, and strict CSP/security headers.

## Repository layout

| Path                 | Purpose                                                                     |
| -------------------- | --------------------------------------------------------------------------- |
| `apps/web`           | Next.js 16 App Router UI, 3D studio, dashboard, `/api/v1/*` proxy           |
| `apps/api`           | Express 5 API: auth, catalogue, pricing, designs, quotes, admin, agent      |
| `packages/contracts` | Shared Zod schemas and PKR money formatting used by both sides              |
| `packages/database`  | Prisma 7 schema, migrations, seed, and verification script                  |
| `scripts`            | Playwright and HTTP verification suites                                     |
| `docs`               | Architecture, API, data model, AI agent, test plan, and deployment runbooks |
| `assets`, `ui-ux`    | Source 3D assets, product illustrations, and design references              |

## Requirements

- **Node.js 24+** (`node --version`)
- **pnpm 11.20** (`corepack enable` — the version is pinned in `package.json`)
- **PostgreSQL** — Neon Free (recommended) or a local PostgreSQL 16 instance
- **Optional:** a free Groq API key for the live AI agent (leave `AI_PROVIDER=mock` to run fully offline)
- **Browser checks only:** Chrome or Edge installed locally (`playwright-core` drives the system browser)

## Local setup

### 1. Install dependencies

```bash
corepack enable
pnpm install
```

`postinstall` generates the Prisma client into `packages/database/generated/`; never edit that folder.

### 2. Create the environment file

Create `.env.local` in the repository root from the template:

```powershell
# PowerShell
Copy-Item .env.example .env.local
```

```bash
# macOS / Linux
cp .env.example .env.local
```

Fill in the empty values in `.env.local`:

| Variable                                     | Local value / notes                                                                                   |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                               | Pooled PostgreSQL URL used by the API at runtime                                                      |
| `DIRECT_URL`                                 | Direct (non-pooled) URL used for migrations and seeding                                               |
| `BETTER_AUTH_SECRET`                         | 32+ random bytes, e.g. `openssl rand -base64 32`                                                      |
| `SEED_ADMIN_PASSWORD` / `SEED_DEMO_PASSWORD` | Required by the seed and by the one-click demo buttons on `/login`; leave blank to disable demo login |
| `GROQ_API_KEY`                               | Optional; leave `AI_PROVIDER=mock` if you do not have a key                                           |

Local defaults are already set in `.env.example`: web on `http://localhost:3000`, API on `http://localhost:4000`, `WEB_ORIGIN`/`BETTER_AUTH_URL` on `http://localhost:3000`. The API reads `.env.local` from the repository root; the web app proxies `/api/v1/*` to `API_ORIGIN` (defaults to `http://localhost:4000`).

### 3. Prepare the database

```bash
pnpm db:deploy      # applies prisma/migrations using DIRECT_URL
pnpm db:seed        # idempotent; creates workspace, 15 products, demo customer, admin
pnpm db:verify      # read-only assertions on migration state and seeded prices
```

Use `pnpm db:deploy` against Neon Free — `pnpm db:migrate` (`prisma migrate dev`) expects a shadow database and is only for authoring new migrations against local PostgreSQL. If your provider cannot create a shadow database automatically, set `SHADOW_DATABASE_URL` to a second empty database.

### 4. Start the app

```bash
pnpm dev
```

This starts both services with live reload:

- Web: <http://localhost:3000>
- API: <http://localhost:4000> (health check: <http://localhost:4000/api/v1/health>)

Open <http://localhost:3000>. The browser only calls the web origin; Next.js rewrites `/api/v1/*` to the API, so session cookies stay first-party and no CORS is needed.

### 5. Sign in

- **Admin:** `admin@furnigrid.pk` with the password from `SEED_ADMIN_PASSWORD`
- **Customer:** `demo@furnigrid.pk` with the password from `SEED_DEMO_PASSWORD` (seeded with a sample design)
- **New customer:** register at `/register`
- The `/login` page also has one-click demo buttons that resolve the seeded accounts server-side when both seed passwords are set.

Use a throwaway password locally; seed passwords are never hardcoded in the repository.

## Commands

| Command                         | What it does                                                |
| ------------------------------- | ----------------------------------------------------------- |
| `pnpm dev`                      | Run web + API together                                      |
| `pnpm build` / `pnpm typecheck` | Production build / TypeScript across all workspace packages |
| `pnpm test`                     | API unit tests (Node test runner, offline `MockProvider`)   |
| `pnpm format` / `format:check`  | Prettier write / verify                                     |
| `pnpm db:generate`              | Regenerate Prisma client                                    |
| `pnpm db:deploy`                | Apply committed migrations (`DIRECT_URL`)                   |
| `pnpm db:migrate`               | Create/apply dev migrations (needs shadow DB; not for Neon) |
| `pnpm db:seed` / `db:verify`    | Seed the database / verify migration and seed assertions    |
| `pnpm security:audit`           | `pnpm audit --prod --audit-level high`                      |

### Verification suites

These are the project's integration suite. Review `docs/TEST_PLAN.md` for what each one asserts.

- **API in-process suites:** `auth:verify`, `catalogue:verify`, `configurations:verify`, `pricing:verify`, `designs:verify`, `quotes:verify`, `admin:verify`, `agent:verify`, `security:verify`. They boot the API in-process; some also accept `--base-url http://localhost:3000` to run through the Next proxy.
- **Browser suites (require `pnpm dev` running on port 3000):** `e2e:verify`, `ui:verify`, `a11y:verify`, `agent-ui:verify`. They drive local Chrome/Edge via `playwright-core`.
- **Deployment checks:** `pnpm deploy:verify` runs 36 static preflight checks; add `-- --base-url https://<vercel-domain>` with `VERIFY_DEPLOY_EMAIL` / `VERIFY_DEPLOY_PASSWORD` for the 76-check live smoke.

Rate limits are in-memory per API instance. Running many rate-heavy suites back-to-back through the proxy can return `429`; restart `pnpm dev` or wait for the 5-minute window to reset.

## Architecture notes

- **Server is authoritative.** All validation, pricing, ownership, and role checks run in the Express API. Prices are integer paisa formatted with `formatPkr` from `@furnigrid/contracts` (PKR only).
- **Same-origin by design.** The browser never calls the API origin directly. Next.js rewrites `/api/v1/*` to `API_ORIGIN`; there is no CORS middleware. `API_ORIGIN` is read at build time in production.
- **Roles live on `Membership.role`.** Public registration always creates a CUSTOMER; admin access requires the seeded admin membership.
- **AI is read-only and capped.** Six allowlisted tools, per-run call/retry/timeout limits, one active run per conversation, and per-user/guest rate limits. Without `GROQ_API_KEY` the agent disables cleanly and the rest of the app keeps working.
- **Cold starts are handled.** `ApiWake` probes `/api/v1/health` from the root layout on every route, shows a retry banner while a sleeping API boots, and refreshes server components once it answers.
- **3D degrades gracefully.** The viewer checks the GLB before mounting WebGL, renders on demand, and falls back to a 2D product image with working pricing if the model fails.

## Deployment

The production deployment uses free tiers only: Vercel Hobby (web), Render Free (API, Singapore), Neon Free (PostgreSQL), ImgBB (product images), and Groq (AI).

- `render.yaml` defines the Render Blueprint (Node 24, `pnpm db:generate` in the build, health check `/api/v1/health`, `TRUST_PROXY=2`).
- `apps/web/vercel.json` defines the workspace-root install/build for Vercel (Root Directory `apps/web`, Node 24.x).
- Web needs only `API_ORIGIN` and `NEXT_PUBLIC_SITE_URL`. Database, auth, Groq, ImgBB, and seed-password secrets belong on the API only.
- `WEB_ORIGIN` and `BETTER_AUTH_URL` on Render must be the exact Vercel origin, with no trailing slash.

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the full provisioning order, environment tables, verification steps, and troubleshooting.

## Documentation

- [`FurniGrid_SRS.md`](FurniGrid_SRS.md) — software requirements specification
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — topology, request flows, design decisions
- [`docs/API.md`](docs/API.md) — endpoints, payloads, error envelope
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — schema, roles, seed data
- [`docs/AI_AGENT.md`](docs/AI_AGENT.md) — agent tools, limits, provider setup
- [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md) — test coverage and verification commands
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — free-tier deployment runbook
- [`FurniGrid_Project_Report.pdf`](FurniGrid_Project_Report.pdf) — project report

## Troubleshooting

| Symptom                                             | Fix                                                                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `ERR_MODULE_NOT_FOUND: packages/database/generated` | Run `pnpm db:generate` (or `pnpm install`)                                                                              |
| `P1001` / database unreachable                      | Check `DATABASE_URL` (pooled) for runtime and `DIRECT_URL` (direct) for migrations; confirm Neon is not suspended       |
| Sign-in returns `403 Invalid origin`                | `WEB_ORIGIN` and `BETTER_AUTH_URL` must both equal the exact web origin (no trailing slash); restart `pnpm dev`         |
| API calls return 500/404 through the web app        | Confirm the API is running on port 4000 and `API_ORIGIN` matches it; `/api/v1/health` should return `200` with `db: up` |
| `/login` demo buttons return `503`                  | Set `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` in the root `.env.local` and restart the API                         |
| Browser suites cannot launch a browser              | Install Chrome/Edge, or set `CHROME_PATH` to the executable path                                                        |
| Agent replies are unavailable / `503`               | Set `GROQ_API_KEY` with `AI_PROVIDER=groq`, or use `AI_PROVIDER=mock` for offline work                                  |
