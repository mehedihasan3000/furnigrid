# FurniGrid — Deployment Guide

**Version:** 1.2
**Status:** Deployed on free tiers (Day 20) — live at <https://furnigrid.vercel.app>
**Source of truth:** [`FurniGrid_SRS.md`](../FurniGrid_SRS.md) (v1.1, §10)

**Target cost: $0. No credit card on any service.**

---

## 1. Service Matrix

| Component | Service                 | Region      | Free-tier constraint                                                    |
| --------- | ----------------------- | ----------- | ----------------------------------------------------------------------- |
| Web       | Vercel Hobby            | Global edge | 100 GB bandwidth/mo; non-commercial use; function duration limits       |
| API       | Render Free Web Service | Singapore   | ~15 min idle → spin down; ~1 min cold start; 512 MB RAM; ephemeral disk |
| DB        | Neon Free               | Singapore   | ~1 GB storage; 100 CU-hours/mo; scale-to-zero after ~5 min              |
| Images    | ImgBB Free              | Global      | Image hosting only; direct links; no GLB hosting                        |
| AI        | Groq free tier          | Global      | Per-model rate limits; no paid fallback                                 |

> Do **not** use Render Free PostgreSQL: its free instance expires after 30 days.

### Live reference deployment (Day 20)

| Component | Where                                          | Notes                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web       | <https://furnigrid.vercel.app>                 | Vercel project `furnigrid`, Root Directory `apps/web`, Node 24.x, `API_ORIGIN=https://furnigrid-api.onrender.com`, `NEXT_PUBLIC_SITE_URL=https://furnigrid.vercel.app`. Deployed with `vercel deploy --prod` from the CLI and not Git-linked (install the Vercel GitHub App and run `vercel git connect` if push-to-deploy is wanted)                                                                              |
| API       | <https://furnigrid-api.onrender.com>           | Render Free web service `furnigrid-api` (Singapore, Node 24.12.0) created with the same settings as `render.yaml`; `WEB_ORIGIN` = `BETTER_AUTH_URL` = `https://furnigrid.vercel.app`, `TRUST_PROXY=2`, generated `BETTER_AUTH_SECRET`. Auto-deploy on `main` is enabled; trigger a deploy from the Render dashboard or `POST https://api.render.com/v1/services/<service-id>/deploys` if a push does not start one |
| DB        | Neon Free (Singapore)                          | Pooled `DATABASE_URL` + direct `DIRECT_URL`; migrations applied and seed loaded (`pnpm db:verify` 44/44)                                                                                                                                                                                                                                                                                                           |
| Source    | <https://github.com/mehedihasan3000/furnigrid> | Public repository, branch `main`                                                                                                                                                                                                                                                                                                                                                                                   |

---

## 2. Environments

| Env     | Web               | API                   | DB                            | Purpose                                |
| ------- | ----------------- | --------------------- | ----------------------------- | -------------------------------------- |
| Local   | `localhost:3000`  | `localhost:4000`      | Neon branch or local Postgres | Development                            |
| Preview | Vercel preview    | Render (same service) | Neon (same branch)            | Optional; may be skipped to save quota |
| Demo    | Vercel production | Render production     | Neon main                     | Supervisor review                      |

Keep one database for the demo. Use a Neon branch only if you need to reset without losing the demo data.

---

## 3. Environment Variables

### 3.1 API (Render)

| Variable                     | Example                                               | Notes                                                                                                          |
| ---------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `NODE_VERSION`               | `24.12.0`                                             | Pinned so Render matches the workspace engine                                                                  |
| `NODE_ENV`                   | `production`                                          |                                                                                                                |
| `PORT`                       | `10000`                                               | Render provides it; read from `process.env.PORT`                                                               |
| `TRUST_PROXY`                | `2`                                                   | Reverse-proxy hops: Vercel → Render (see §5). Must be set to `2` on Render; the production default is also `2` |
| `DATABASE_URL`               | `postgresql://…@…-pooler.…/furnigrid?sslmode=require` | Pooled                                                                                                         |
| `DIRECT_URL`                 | `postgresql://…@…/furnigrid?sslmode=require`          | Direct, migrations only                                                                                        |
| `BETTER_AUTH_SECRET`         | 32+ random bytes                                      | `openssl rand -base64 32`; `render.yaml` uses `generateValue: true`                                            |
| `BETTER_AUTH_URL`            | `https://furnigrid.vercel.app`                        | Must equal the final Vercel origin exactly                                                                     |
| `WEB_ORIGIN`                 | `https://furnigrid.vercel.app`                        | Must equal `BETTER_AUTH_URL`; Better Auth + CSRF origin allowlist                                              |
| `GROQ_API_KEY`               | `gsk_…`                                               | Never expose to web                                                                                            |
| `SEED_DEMO_PASSWORD`         | same as local seed                                    | Server-only; one-click customer demo sign-in. Unset → `/login` demo buttons return 503                         |
| `SEED_ADMIN_PASSWORD`        | same as local seed                                    | Server-only; one-click admin demo sign-in. Unset → `/login` demo buttons return 503                            |
| `GROQ_MODEL`                 | `openai/gpt-oss-120b`                                 | Verified 16 Dec 2026; free tier is 10 RPM                                                                      |
| `AI_PROVIDER`                | `groq`                                                | `mock` for offline demo                                                                                        |
| `RATE_LIMIT_WINDOW_MS`       | `300000`                                              | Public API window (validate/estimate/quotes)                                                                   |
| `RATE_LIMIT_MAX`             | `60`                                                  | Tune per route                                                                                                 |
| `AUTH_RATE_LIMIT_WINDOW_MS`  | `300000`                                              | Shared sign-in/sign-up window                                                                                  |
| `AUTH_RATE_LIMIT_MAX`        | `20`                                                  | Per-IP credential attempts                                                                                     |
| `AGENT_RATE_LIMIT_WINDOW_MS` | `300000`                                              | Agent window                                                                                                   |
| `AGENT_RATE_LIMIT_MAX`       | `10`                                                  | Per signed-in user                                                                                             |
| `AGENT_RATE_LIMIT_IP_MAX`    | `20`                                                  | Per guest IP                                                                                                   |

### 3.2 Web (Vercel)

| Variable                   | Example                              | Notes                                                                                                                                              |
| -------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_ORIGIN`               | `https://furnigrid-api.onrender.com` | Used by the `/api/v1/*` rewrite. **Read at build time**, so set it in Vercel before building (Production + Preview) and redeploy after changing it |
| `NEXT_PUBLIC_SITE_URL`     | `https://furnigrid.vercel.app`       | Canonical/OG; same origin as `WEB_ORIGIN`                                                                                                          |
| `NEXT_PUBLIC_IMG_FALLBACK` | `/fallback/executive-desk.svg`       | Local placeholder (optional)                                                                                                                       |

**Never** put `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `GROQ_API_KEY`, `IMGBB_API_KEY`, or the seed passwords in Vercel. The web app must not need them; `pnpm deploy:verify` and `pnpm security:verify` scan the web sources and built client bundle for server-only secret names/values. Use Node.js **24.x** in the Vercel project settings.

---

## 4. Provisioning Order

### Step 1 — Neon

1. Create a project in the Singapore region.
2. Copy the **pooled** connection string → `DATABASE_URL`.
3. Copy the **direct** connection string → `DIRECT_URL`.
4. Keep the compute size minimal; enable scale-to-zero.
5. Do not create extra branches unless needed.
6. Bootstrap from the repository root:

   ```bash
   pnpm db:deploy   # applies prisma/migrations to DIRECT_URL
   pnpm db:seed     # idempotent; safe to re-run
   pnpm db:verify   # 44 read-only assertions
   ```

   `prisma migrate dev` is not used against Neon: it wants a shadow database that Neon Free will not create automatically. Set `SHADOW_DATABASE_URL` to a second empty Neon database only if you need `migrate dev`.

### Step 2 — Render

The repository ships a Blueprint (`render.yaml` at the repo root): free plan, Singapore, Node `24.12.0`, build `corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm db:generate`, start `pnpm --filter @furnigrid/api start`, health check `/api/v1/health`, `TRUST_PROXY=2`, and `generateValue: true` for `BETTER_AUTH_SECRET`.

1. Push the repository to GitHub.
2. Render → **New → Blueprint** → connect the repository → Apply. Render creates `furnigrid-api` from `render.yaml` on `main`.
3. Fill the `sync: false` env vars from §3.1: `WEB_ORIGIN`, `BETTER_AUTH_URL` (both the final Vercel origin, set in Step 3), `DATABASE_URL`, `DIRECT_URL`, `GROQ_API_KEY`.
4. Confirm the service is **Free** and the region is **Singapore**; do not add disks or extra instances.
5. Health check: `GET https://<render-service>.onrender.com/api/v1/health` returns `200` with `db: "up"`.
6. From your machine with `.env.local` pointing at Neon, apply migrations and seed once:

   ```bash
   pnpm db:deploy   # uses DIRECT_URL
   pnpm db:seed     # idempotent
   pnpm db:verify
   ```

   (Or run those three commands from a Render shell if your plan exposes one. Never run `migrate dev` against Neon.)

> To configure the service manually instead of the Blueprint: root directory = repository root; build `corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm db:generate`; start `pnpm --filter @furnigrid/api start`; health check path `/api/v1/health`; add the §3.1 env vars including `TRUST_PROXY=2`.

> `tsx` is a regular dependency of `apps/api` because the API runs from TypeScript source in production; only dev-only tooling stays in `devDependencies`. The build step installs dev dependencies so the Prisma CLI is available, then runs `pnpm db:generate` explicitly: `packages/database/generated/` is git-ignored, and a cached Render install ("Already up to date") skips the root `postinstall` hook on later deploys, which previously left the new instance without a generated Prisma client. Keep `pnpm db:generate` in the build command even though `postinstall` also calls it.

> Render's disk is ephemeral. Never write uploads or SQLite there. Assets live in git or ImgBB.

### Step 3 — Vercel

`apps/web/vercel.json` pins the framework (`nextjs`), the workspace-root install (`cd ../.. && pnpm install --frozen-lockfile`) and the build (`pnpm --filter @furnigrid/web build`).

1. Push the repository to GitHub if not already pushed.
2. Vercel → **Add New → Project** → import the repository.
3. Root Directory: `apps/web` (keep **Include files outside of the Root Directory in the Build Step** enabled; the build needs `packages/contracts` and the workspace lockfile).
4. Framework Preset: Next.js; Node.js Version: 24.x. Leave install/build commands to `apps/web/vercel.json`.
5. Add env vars from §3.2 before the first deploy: `API_ORIGIN=https://<render-service>.onrender.com`, `NEXT_PUBLIC_SITE_URL=https://<vercel-domain>` (use the production domain assigned to the project).
6. Deploy; copy the production URL (for example `https://furnigrid.vercel.app`) into Render's `WEB_ORIGIN` and `BETTER_AUTH_URL` — both must be the **exact same origin**, with no trailing slash.
7. Redeploy the Render service so Better Auth, the CSRF origin guard, and `NODE_ENV=production` (Secure session cookie) use the final origin.
8. If you change `API_ORIGIN`, redeploy the Vercel project: Next.js compiles the rewrite destination into the build.

### Step 4 — Verify the public deployment

```bash
# Static preflight (Render Blueprint, Vercel config, proxy boundary, secret separation)
pnpm deploy:verify

# Live smoke through the public Vercel origin (add credentials to test the Secure session cookie)
VERIFY_DEPLOY_EMAIL=demo@furnigrid.pk VERIFY_DEPLOY_PASSWORD=<seed-password> \
  pnpm deploy:verify -- --base-url https://<vercel-domain>
```

The live check (76 checks against the public URL) asserts the web security headers/CSP/HSTS, `/register`, `/api/v1/health` (`db: "up"`), PKR catalogue data, ImgBB image URLs, local GLB path, agent reachability, and — when credentials are supplied — that sign-in sets an `HttpOnly; Secure; SameSite=Lax` first-party cookie, omits the raw `token` from the JSON body, `/api/v1/me` resolves through the proxy, and sign-out invalidates the cookie. `pnpm e2e:verify -- --base-url https://furnigrid.vercel.app` additionally drives real Chrome/Edge through registration, studio pricing, design save/reopen, quote submission/replay, admin review and privacy boundaries (35/35 on the live URL).

Vercel applies the web project's strict production CSP headers to proxied `/api/v1/*` responses (so they match the homepage CSP); the direct Render origin still returns Helmet's JSON-only `default-src 'none'` CSP. `pnpm deploy:verify` accepts either strict policy.

Then walk the demo in a clean/incognito browser: `/register` creates a CUSTOMER account, sign in, configure and save a design, submit a quote, open the admin review queue with the seeded admin, and send one agent message. `pnpm db:verify` (against Neon) confirms seed data. The full suites (`pnpm auth:verify`, `pnpm e2e:verify`, `pnpm security:verify`, `pnpm a11y:verify`, `pnpm ui:verify`, `pnpm agent-ui:verify`, `pnpm agent:verify`) can be pointed at the public URL with `--base-url https://<vercel-domain>` where supported; provider-driven agent turns and rate-limit windows run in-process only.

### Step 5 — ImgBB

1. Create a free account (no card) and copy the API key from <https://api.imgbb.com/>.
2. Put it in `.env.local` as `IMGBB_API_KEY` (never in a `NEXT_PUBLIC_` variable).
3. Render the seeded illustrations to PNG: `pnpm images:render` (needs Chrome; set `CHROME_PATH` if it is not in a standard location).
4. Upload them: `pnpm images:upload`. Public URLs land in `assets/product-images/imgbb.json`.
5. Run `pnpm db:seed`; the seed prefers the hosted URLs and falls back to `apps/web/public/fallback/` when the index is missing.
6. Re-upload after changing an image with `pnpm images:upload -- --force`. The ImgBB delete URLs are not stored in the repo.

### Step 6 — Groq

1. Create a free API key in the Groq console.
2. Add it to Render only.
3. Run the capability spike (see `AI_AGENT.md` §3).
4. Set `GROQ_MODEL=openai/gpt-oss-120b` (verified 16 Dec 2026; free tier is 10 RPM).

---

## 5. Proxy Configuration

`apps/web/next.config.ts`:

```ts
const nextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${process.env.API_ORIGIN}/api/v1/:path*`,
      },
    ];
  },
};
export default nextConfig;
```

Notes:

- Rewrites keep the browser on one origin, so the session cookie is first-party (`Path=/`, `HttpOnly`, `Secure` in production, `SameSite=Lax`).
- `API_ORIGIN` is read when `next build` runs, so it must be present in Vercel's build environment (not only at runtime).
- Public registration lives at `/register` (linked from `/login`) and posts to `/api/v1/auth/sign-up/email` through the same proxy; it always provisions a `CUSTOMER`, never an admin. Email verification/password reset (FR-AUTH-04) are deferred P1 items (no email provider on free tier).
- If streaming (SSE) is added later, use a route handler that forwards the stream instead of a rewrite.
- Do not add a wildcard `/api/*` rewrite; only `/api/v1/*`.

### Express behind the proxy

```ts
// apps/api/src/lib/trust-proxy.ts: 1 hop locally (Next rewrite), 2 in production (Vercel → Render)
app.set("trust proxy", env.trustProxy);
```

- Local development: browser → Next dev server (`:3000`) → API (`:4000`) = **1** trusted hop.
- Production: browser → Vercel → Render = **2** trusted hops (two reverse proxies). Trusting only one would make every visitor share Vercel's egress IP and collapse the per-IP public/auth/guest-agent rate-limit buckets into one; trusting the client-supplied `X-Forwarded-For` entries would let a client spoof its IP to reset buckets. With `2`, Express takes the address appended by the outermost trusted proxy chain.
- `TRUST_PROXY` overrides the default (`0`-`10`); malformed values fall back to the environment default instead of throwing. `render.yaml` sets `TRUST_PROXY=2`; `.env.example` documents it.
- Use `req.ip` only after `trust proxy` is set correctly. Never trust client-supplied `x-forwarded-for` for security decisions beyond rate limiting.

### Session token handling

Better Auth's credential POSTs (`sign-in/email`, `sign-up/email`) return `{ user, token }` alongside the `Set-Cookie` header. The API wraps those responses with `stripSessionToken` (`apps/api/src/middleware/auth-response.ts`) and removes the top-level `token`, so the `HttpOnly` cookie is the only credential the browser holds. `pnpm deploy:verify --base-url …` asserts this on the public origin; `pnpm auth:verify` asserts it in-process.

---

## 6. Build and Quality Commands

```bash
pnpm install
pnpm typecheck
pnpm test                 # 118 unit tests (pnpm test:agent = 86 agent subset)
pnpm build
pnpm format:check
pnpm deploy:verify        # static deployment preflight
```

Integration/verification suites (API in-process against Neon, or add `--base-url http://localhost:3000` through the dev proxy where supported): `pnpm db:verify`, `pnpm auth:verify`, `pnpm catalogue:verify`, `pnpm configurations:verify`, `pnpm pricing:verify`, `pnpm designs:verify`, `pnpm quotes:verify`, `pnpm admin:verify`, `pnpm agent:verify`, `pnpm security:verify`, `pnpm e2e:verify`, `pnpm agent-ui:verify`, `pnpm ui:verify`, `pnpm a11y:verify`. See `docs/TEST_PLAN.md`.

Run these locally before every push. There is no required CI service; a failing local check is the gate.

---

## 7. Demo Warm-Up

Free tiers sleep. Before a supervisor review:

1. Open the API health URL 2–3 minutes before the demo: `GET /api/v1/health`.
2. Load the homepage and one product page to warm Vercel and Neon.
3. Open the studio once so the GLB is cached in the browser.
4. Send one agent message to confirm Groq is reachable.
5. Keep a backup screen recording and screenshots.

Do **not** build an uptime-ping loop to keep Render awake — it is unnecessary and can look like quota abuse. A manual warm-up is enough.

---

## 8. Cold-Start UX

- The root layout mounts `ApiWake` (`apps/web/components/api-wake.tsx`), so **every route** fires `GET /api/v1/health` through the same-origin proxy as soon as the app loads, without blocking rendering. Warm loads answer on the first probe and show nothing.
- When the API is asleep the bottom banner shows "Waking the studio…" and retries with backoff (short first probe, then 15 s attempts with growing delays) for roughly two minutes. On the first successful answer it calls `router.refresh()` so server components that rendered their "not reachable" state during the cold start swap in real database data without a manual reload.
- If the retries run out, the banner switches to "The studio is not responding." with a **Retry** button that restarts the probe and refreshes on success. Pages also keep their own "Try again" / "Reload" button.
- Never show a final price or "saved" state while the request is pending.
- The 3D viewer can render before the API wakes if the schema is cached client-side; keep a skeleton otherwise.

---

## 9. Troubleshooting

| Symptom                                                                | Likely cause                                                  | Fix                                                                                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401 on every write                                                     | Cookie not set / wrong origin                                 | Check `BETTER_AUTH_URL`, `SameSite`, HTTPS, proxy headers; confirm sign-in `Set-Cookie` has `Secure` and the browser is on the Vercel HTTPS origin                                       |
| 403 "Invalid origin" on sign-in                                        | `WEB_ORIGIN` mismatch                                         | Set `WEB_ORIGIN` and `BETTER_AUTH_URL` to the exact Vercel origin (same value, no trailing slash) and redeploy Render                                                                    |
| Every visitor shares one rate-limit bucket / 429s after a few requests | `trust proxy` hop count wrong                                 | Keep `TRUST_PROXY=2` in production (Vercel → Render); check `render.yaml` or the Render env                                                                                              |
| `/api/v1/*` returns 404/500 on Vercel                                  | `API_ORIGIN` missing at build time or wrong Render URL        | Set `API_ORIGIN=https://<render-service>.onrender.com` in Vercel and redeploy                                                                                                            |
| Vercel build cannot resolve `@furnigrid/contracts`                     | Root directory or workspace install wrong                     | Root Directory `apps/web`, keep "Include files outside of the Root Directory" enabled, let `apps/web/vercel.json` run the workspace install/build                                        |
| `/register` missing                                                    | Old web deployment                                            | Redeploy Vercel from a commit that includes `apps/web/app/register`                                                                                                                      |
| `P1001` DB unreachable                                                 | Neon suspended or wrong string                                | Use pooled URL at runtime, direct for migrations                                                                                                                                         |
| Images broken                                                          | ImgBB link expired or hotlink blocked                         | Re-upload; keep local fallback                                                                                                                                                           |
| GLB 404                                                                | Wrong path or not committed                                   | Check `apps/web/public/models/` and the built output                                                                                                                                     |
| Agent 502                                                              | Groq key/rate limit                                           | Verify key, model name, and quota                                                                                                                                                        |
| Agent 503 disabled                                                     | `GROQ_API_KEY` / `AI_PROVIDER` missing on Render              | Set `GROQ_API_KEY` and `AI_PROVIDER=groq` on the API service only                                                                                                                        |
| Slow first request                                                     | Render cold start                                             | Warm up; show loading state                                                                                                                                                              |
| Deploy fails at start or on Prisma                                     | `ERR_MODULE_NOT_FOUND: packages/database/generated/client.js` | `packages/database/generated/` is git-ignored and a cached install skips `postinstall`; keep `pnpm db:generate` in the build command after `pnpm install --frozen-lockfile --prod=false` |
| Migrations fail on Render                                              | Using pooled URL                                              | Use `DIRECT_URL` for `migrate deploy`                                                                                                                                                    |

---

## 10. Cost Guardrails

- No paid plan may be enabled, even temporarily.
- No add-ons: no extra Render instances, no Vercel Pro, no Neon paid compute.
- Keep the seed small (one workspace, four products).
- Compress images and GLBs; bandwidth is the easiest free limit to hit.
- Delete unused Neon branches and old Render deploys.
- If a limit is reached, degrade the feature — do not upgrade.

---

## 11. Security Configuration Checklist

- [x] HTTPS everywhere; HSTS optional on the Vercel domain.
  - Vercel serves the web app over HTTPS; `apps/web/next.config.ts` emits `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` and `upgrade-insecure-requests` only in production. Render terminates TLS in front of the API.
- [x] Session cookie: `HttpOnly`, `Secure`, `SameSite=Lax`.
  - Better Auth sets the first-party session cookie through the same-origin Next proxy; `pnpm security:verify` asserts the attributes on the real `Set-Cookie` and checks that passwords are stored hashed (never returned) and that admin comes only from seeded `Membership.role`. Credential POST JSON has its top-level `token` stripped (`stripSessionToken`), so the HttpOnly cookie is the only credential handed to the browser; a missing workspace membership is repaired lazily at session resolution instead of locking the account out.
- [x] Reverse-proxy hop count matches the deployment chain.
  - `env.trustProxy` / `TRUST_PROXY`: 1 hop locally (Next dev rewrite), 2 hops in production (Vercel → Render); malformed values fall back to the environment default. This keeps per-IP rate limits per visitor without trusting client-supplied `X-Forwarded-For` entries.
- [x] Public registration is CUSTOMER-only.
  - `/register` validates with `signUpInputSchema`, calls Better Auth `sign-up/email`, and accepts no role or workspace field; self-registered accounts cannot open `/admin` (`pnpm auth:verify` + `pnpm e2e:verify`).
- [x] `WEB_ORIGIN` allowlist for Better Auth's `Origin` check; there is no CORS because the browser only calls the Vercel origin.
  - `WEB_ORIGIN`/`trustedOrigins` drive both Better Auth and `sameOriginGuard`; the API mounts no CORS middleware. Set `WEB_ORIGIN` to the exact public Vercel origin (and `BETTER_AUTH_URL` to the same origin) so proxied state-changing requests pass the origin check.
- [x] CSRF check on state-changing requests.
  - `apps/api/src/middleware/csrf.ts` rejects unsafe methods with a foreign or `null` Origin/Referer, a cross-site `Sec-Fetch-Site`, or a cookie-bearing mutation with no Origin (`403 FORBIDDEN`). `pnpm security:verify` covers same-origin, foreign, `null`, cookie-without-Origin, and no-cookie/curl cases.
- [x] Security headers: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`/`frame-ancestors`.
  - Web (`next.config.ts`): restrictive CSP (self scripts/styles with `'unsafe-inline'` for App Router, `'wasm-unsafe-eval'` for the 3D loader's bundled Meshopt WebAssembly decoder, `https://i.ibb.co` images, self connect, no frames/objects/media, `frame-ancestors 'none'`, `form-action 'self'`), `nosniff`, `X-Frame-Options: DENY`, `strict-origin-when-cross-origin`, Permissions-Policy, COOP, HSTS in production, `x-powered-by` off. API (Helmet): JSON-only CSP `default-src/base-uri/form-action/frame-ancestors 'none'`, `no-referrer`, same-origin resource policy, frame denial. Dev CSP adds only `'unsafe-eval'` and HMR websocket.
- [x] Rate limits on auth, validate, estimate, and agent routes.
  - Public limiter on validate/estimate/quotes, per-IP auth credential limiter (`AUTH_RATE_LIMIT_MAX=20` / 5 min) before Better Auth, agent per-user 10 / guest-IP 20 per 5 min; all return `429 RATE_LIMITED` with `Retry-After`. In-memory and per-instance (free tier), which is sufficient for the single Render service.
- [x] No secrets in the repository or client bundle.
  - `pnpm security:verify` scans `.env.example` names, `git ls-files` for tracked secrets, and the built `.next/static` bundle for secret names/values; keep `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `GROQ_API_KEY`, `IMGBB_API_KEY` server-only. Logger redacts authorization/cookie/password/token/secret/apiKey fields.
- [x] `.env.example` contains names only.
  - `pnpm security:verify` asserts every non-comment line is `KEY=` with an empty value.
- [x] Admin seeded, never self-registered.
  - Sign-up always creates a `CUSTOMER` membership; `/api/v1/admin/*` requires `Membership.role === ADMIN`.

Additional Day 18 guards: external media URLs only accept `https://i.ibb.co/<id>/<file>` or `/fallback/<name>.svg` (admin rejection covered by `security:verify`); 3D model URLs are static read-only assets under `/models/`; `effect` is overridden to `3.22.1` (GHSA-7589-6fvf-x4pw); `pnpm security:audit` (`pnpm audit --prod --audit-level high`) is clean; session cookies and auth failures leak no stack traces or internal paths.

Verification: `pnpm deploy:verify` (static preflight; add `--base-url https://<vercel-domain>` for the live public smoke), `pnpm security:verify` (in-process; add `--base-url http://localhost:3000` to test through the web proxy), `pnpm security:audit`, `pnpm auth:verify`, `pnpm a11y:verify`, `pnpm ui:verify`, `pnpm agent-ui:verify`, `pnpm e2e:verify`, and `pnpm build`.

---

## 12. Rollback

1. Vercel → Deployments → promote the previous build.
2. Render → deploy the previous commit (or roll back the service).
3. Database: migrations are forward-only in the MVP. If a migration is bad, restore from a Neon branch/snapshot created before the deploy.
4. Re-run the health check and the demo script after rollback.

---

## 13. Deployment Checklist

Prepared in the repository (verified by `pnpm deploy:verify`):

- [x] `render.yaml` Blueprint: free plan, Singapore, Node 24.12.0, health `/api/v1/health`, `TRUST_PROXY=2`, generated `BETTER_AUTH_SECRET`.
- [x] `apps/web/vercel.json`: Next.js preset, workspace-root frozen-lockfile install, `@furnigrid/web` build.
- [x] Web/server secret separation documented and scanned; no server-only secret name under `apps/web`.

Public deployment (tick when the live URL is up):

- [x] Neon project created; pooled + direct URLs stored.
- [x] Render service deployed from `render.yaml`; health check green; `WEB_ORIGIN` = `BETTER_AUTH_URL` = final Vercel origin (`https://furnigrid.vercel.app`).
- [x] Migrations and seed applied; `pnpm db:verify` passes.
- [x] Vercel deployed; `API_ORIGIN` and `NEXT_PUBLIC_SITE_URL` set.
- [x] `pnpm deploy:verify -- --base-url https://furnigrid.vercel.app` passes (76/76 with sign-in credentials).
- [x] `/api/v1/*` proxy works from a clean browser (health `db: "up"`, catalogue, pricing, agent).
- [x] `/register`, login, save design, quote, admin, and agent flows pass on the public URL (`pnpm e2e:verify -- --base-url https://furnigrid.vercel.app` 35/35; live Groq agent turn with one tool call).
- [x] Session cookie shows `HttpOnly`, `Secure`, `SameSite=Lax` on the public origin (sign-in JSON omits `token`).
- [x] Images load from ImgBB; GLB loads from Vercel.
- [x] No secret appears in the web bundle (only `API_ORIGIN` and `NEXT_PUBLIC_SITE_URL` are set on Vercel).
- [x] Demo warm-up routine rehearsed (register → sign in → configure → save → quote → admin → agent).
- [x] Total cost: $0.
