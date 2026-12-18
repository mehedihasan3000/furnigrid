# FurniGrid — Deployment Guide

**Version:** 1.0
**Status:** Free-tier deployment runbook
**Source of truth:** [`FurniGrid_SRS.md`](../FurniGrid_SRS.md) (v1.1, §10)

**Target cost: $0. No credit card on any service.**

---

## 1. Service Matrix

| Component | Service | Region | Free-tier constraint |
|---|---|---|---|
| Web | Vercel Hobby | Global edge | 100 GB bandwidth/mo; non-commercial use; function duration limits |
| API | Render Free Web Service | Singapore | ~15 min idle → spin down; ~1 min cold start; 512 MB RAM; ephemeral disk |
| DB | Neon Free | Singapore | ~1 GB storage; 100 CU-hours/mo; scale-to-zero after ~5 min |
| Images | ImgBB Free | Global | Image hosting only; direct links; no GLB hosting |
| AI | Groq free tier | Global | Per-model rate limits; no paid fallback |

> Do **not** use Render Free PostgreSQL: its free instance expires after 30 days.

---

## 2. Environments

| Env | Web | API | DB | Purpose |
|---|---|---|---|---|
| Local | `localhost:3000` | `localhost:4000` | Neon branch or local Postgres | Development |
| Preview | Vercel preview | Render (same service) | Neon (same branch) | Optional; may be skipped to save quota |
| Demo | Vercel production | Render production | Neon main | Supervisor review |

Keep one database for the demo. Use a Neon branch only if you need to reset without losing the demo data.

---

## 3. Environment Variables

### 3.1 API (Render)

| Variable | Example | Notes |
|---|---|---|
| `NODE_ENV` | `production` | |
| `PORT` | `10000` | Render provides it; read from `process.env.PORT` |
| `DATABASE_URL` | `postgresql://…@…-pooler.…/furnigrid?sslmode=require` | Pooled |
| `DIRECT_URL` | `postgresql://…@…/furnigrid?sslmode=require` | Direct, migrations only |
| `BETTER_AUTH_SECRET` | 32+ random bytes | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `https://furnigrid.vercel.app` | Public web origin |
| `WEB_ORIGIN` | `https://furnigrid.vercel.app` | Better Auth origin allowlist |
| `GROQ_API_KEY` | `gsk_…` | Never expose to web |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Verified 16 Dec 2026; free tier is 10 RPM |
| `AI_PROVIDER` | `groq` | `mock` for offline demo |
| `RATE_LIMIT_WINDOW_MS` | `300000` | Public API window (validate/estimate/quotes) |
| `RATE_LIMIT_MAX` | `60` | Tune per route |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `300000` | Shared sign-in/sign-up window |
| `AUTH_RATE_LIMIT_MAX` | `20` | Per-IP credential attempts |
| `AGENT_RATE_LIMIT_WINDOW_MS` | `300000` | Agent window |
| `AGENT_RATE_LIMIT_MAX` | `10` | Per signed-in user |
| `AGENT_RATE_LIMIT_IP_MAX` | `20` | Per guest IP |

### 3.2 Web (Vercel)

| Variable | Example | Notes |
|---|---|---|
| `API_ORIGIN` | `https://furnigrid-api.onrender.com` | Used by the proxy |
| `NEXT_PUBLIC_SITE_URL` | `https://furnigrid.vercel.app` | Canonical/OG |
| `NEXT_PUBLIC_IMG_FALLBACK` | `/fallback/executive-desk.svg` | Local placeholder |

**Never** put `DATABASE_URL`, `BETTER_AUTH_SECRET`, or `GROQ_API_KEY` in Vercel. The web app must not need them.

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

1. New → Web Service → connect the repository.
2. Root directory: repository root (the workspace must be installed for the API to resolve `@furnigrid/*`).
3. Build: `pnpm install --frozen-lockfile --prod=false`
4. Start: `pnpm --filter @furnigrid/api start`
5. Health check path: `/api/v1/health` — must return `200` with `db: "up"`.
6. Add env vars from §3.1.
7. Run migrations once from a shell: `pnpm db:deploy`
8. Seed once: `pnpm db:seed`

> `tsx` is a regular dependency of `apps/api` because the API runs from TypeScript source in production; only dev-only tooling stays in `devDependencies`. The build step installs dev dependencies so the Prisma CLI is available for `prisma generate`.

> Render's disk is ephemeral. Never write uploads or SQLite there. Assets live in git or ImgBB.

### Step 3 — Vercel

1. Import the repository; framework preset Next.js.
2. Root directory: `apps/web`.
3. Build: `pnpm install --frozen-lockfile && pnpm --filter @furnigrid/web build`.
4. Add env vars from §3.2.
5. Deploy; copy the production URL into Render's `BETTER_AUTH_URL` and `WEB_ORIGIN`.
6. Redeploy Render so the auth origin and cookies use the final origin.

### Step 4 — ImgBB

1. Create a free account (no card) and copy the API key from <https://api.imgbb.com/>.
2. Put it in `.env.local` as `IMGBB_API_KEY` (never in a `NEXT_PUBLIC_` variable).
3. Render the seeded illustrations to PNG: `pnpm images:render` (needs Chrome; set `CHROME_PATH` if it is not in a standard location).
4. Upload them: `pnpm images:upload`. Public URLs land in `assets/product-images/imgbb.json`.
5. Run `pnpm db:seed`; the seed prefers the hosted URLs and falls back to `apps/web/public/fallback/` when the index is missing.
6. Re-upload after changing an image with `pnpm images:upload -- --force`. The ImgBB delete URLs are not stored in the repo.

### Step 5 — Groq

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

- Rewrites keep the browser on one origin, so the session cookie is first-party.
- If streaming (SSE) is added later, use a route handler that forwards the stream instead of a rewrite.
- Do not add a wildcard `/api/*` rewrite; only `/api/v1/*`.

### Express behind the proxy

```ts
app.set("trust proxy", 1); // Render terminates TLS
```

Use `req.ip` only after `trust proxy` is set correctly. Never trust client-supplied `x-forwarded-for` for security decisions beyond rate limiting.

---

## 6. Build and Quality Commands

```bash
pnpm install
pnpm -r typecheck
pnpm -r lint
pnpm -r test
pnpm --filter @furnigrid/web build
pnpm --filter @furnigrid/api build
```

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

- The client shows "Waking the studio…" after ~2 s of a pending request.
- Retry once automatically with backoff; then show a retry button.
- Never show a final price or "saved" state while the request is pending.
- Cache catalogue responses briefly (e.g. 60 s) to reduce wake-ups.
- The 3D viewer can render before the API wakes if the schema is cached client-side; keep a skeleton otherwise.

---

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| 401 on every write | Cookie not set / wrong origin | Check `BETTER_AUTH_URL`, `SameSite`, HTTPS, proxy headers |
| 403 "Invalid origin" on sign-in | `WEB_ORIGIN` mismatch | Update the Render env to the exact Vercel origin and redeploy |
| `P1001` DB unreachable | Neon suspended or wrong string | Use pooled URL at runtime, direct for migrations |
| Images broken | ImgBB link expired or hotlink blocked | Re-upload; keep local fallback |
| GLB 404 | Wrong path or not committed | Check `apps/web/public/models/` and the built output |
| Agent 502 | Groq key/rate limit | Verify key, model name, and quota |
| Slow first request | Render cold start | Warm up; show loading state |
| Build fails on Prisma | Client not generated | Add `prisma generate` to the build |
| Migrations fail on Render | Using pooled URL | Use `DIRECT_URL` for `migrate deploy` |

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
  - Better Auth sets the first-party session cookie through the same-origin Next proxy; `pnpm security:verify` asserts the attributes on the real `Set-Cookie` and checks that passwords are stored hashed (never returned) and that admin comes only from seeded `Membership.role`.
- [x] `WEB_ORIGIN` allowlist for Better Auth's `Origin` check; there is no CORS because the browser only calls the Vercel origin.
  - `WEB_ORIGIN`/`trustedOrigins` drive both Better Auth and `sameOriginGuard`; the API mounts no CORS middleware. Set `WEB_ORIGIN` to the exact public Vercel origin (and `BETTER_AUTH_URL` to the same origin) so proxied state-changing requests pass the origin check.
- [x] CSRF check on state-changing requests.
  - `apps/api/src/middleware/csrf.ts` rejects unsafe methods with a foreign or `null` Origin/Referer, a cross-site `Sec-Fetch-Site`, or a cookie-bearing mutation with no Origin (`403 FORBIDDEN`). `pnpm security:verify` covers same-origin, foreign, `null`, cookie-without-Origin, and no-cookie/curl cases.
- [x] Security headers: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`/`frame-ancestors`.
  - Web (`next.config.ts`): restrictive CSP (self scripts/styles with `'unsafe-inline'` for App Router, `https://i.ibb.co` images, self connect, no frames/objects/media, `frame-ancestors 'none'`, `form-action 'self'`), `nosniff`, `X-Frame-Options: DENY`, `strict-origin-when-cross-origin`, Permissions-Policy, COOP, HSTS in production, `x-powered-by` off. API (Helmet): JSON-only CSP `default-src/base-uri/form-action/frame-ancestors 'none'`, `no-referrer`, same-origin resource policy, frame denial. Dev CSP adds only `'unsafe-eval'` and HMR websocket.
- [x] Rate limits on auth, validate, estimate, and agent routes.
  - Public limiter on validate/estimate/quotes, per-IP auth credential limiter (`AUTH_RATE_LIMIT_MAX=20` / 5 min) before Better Auth, agent per-user 10 / guest-IP 20 per 5 min; all return `429 RATE_LIMITED` with `Retry-After`. In-memory and per-instance (free tier), which is sufficient for the single Render service.
- [x] No secrets in the repository or client bundle.
  - `pnpm security:verify` scans `.env.example` names, `git ls-files` for tracked secrets, and the built `.next/static` bundle for secret names/values; keep `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `GROQ_API_KEY`, `IMGBB_API_KEY` server-only. Logger redacts authorization/cookie/password/token/secret/apiKey fields.
- [x] `.env.example` contains names only.
  - `pnpm security:verify` asserts every non-comment line is `KEY=` with an empty value.
- [x] Admin seeded, never self-registered.
  - Sign-up always creates a `CUSTOMER` membership; `/api/v1/admin/*` requires `Membership.role === ADMIN`.

Additional Day 18 guards: external media URLs only accept `https://i.ibb.co/<id>/<file>` or `/fallback/<name>.svg` (admin rejection covered by `security:verify`); 3D model URLs are static read-only assets under `/models/`; `effect` is overridden to `3.22.1` (GHSA-7589-6fvf-x4pw); `pnpm security:audit` (`pnpm audit --prod --audit-level high`) is clean; session cookies and auth failures leak no stack traces or internal paths.

Verification: `pnpm security:verify` (in-process; add `--base-url http://localhost:3000` to test through the web proxy), `pnpm security:audit`, `pnpm a11y:verify`, `pnpm ui:verify`, `pnpm agent-ui:verify`, and `pnpm build`.

---

## 12. Rollback

1. Vercel → Deployments → promote the previous build.
2. Render → deploy the previous commit (or roll back the service).
3. Database: migrations are forward-only in the MVP. If a migration is bad, restore from a Neon branch/snapshot created before the deploy.
4. Re-run the health check and the demo script after rollback.

---

## 13. Deployment Checklist

- [ ] Neon project created; pooled + direct URLs stored.
- [ ] Render service deployed; health check green.
- [ ] Migrations and seed applied.
- [ ] Vercel deployed; env vars set.
- [ ] `/api/v1/*` proxy works from the browser.
- [ ] Login, save design, quote, admin, and agent flows pass on the public URL.
- [ ] Images load from ImgBB; GLB loads from Vercel.
- [ ] No secret appears in the web bundle.
- [ ] Demo warm-up routine rehearsed.
- [ ] Total cost: $0.
