# FurniGrid — Project Plan

**Version:** 1.0
**Status:** Active delivery plan
**Prepared:** 15 December 2026
**Source of truth:** [`FurniGrid_SRS.md`](../FurniGrid_SRS.md) (v1.1)
**Delivery context:** Personal internship evaluation project — free-tier services only, no paid plans, no credit card

---

## 1. Purpose

This plan turns the SRS into a 21-day, solo-developer delivery schedule with explicit priorities, a definition of done, and a demo script. It does not add requirements. If this plan and the SRS disagree, the SRS wins and this plan is corrected.

The build must remain:

- **Free-tier only** — Vercel Hobby, Render Free, Neon Free, ImgBB Free, Groq free tier.
- **Pakistan-first** — PKR, `en-PK`, locally credible seed content.
- **Evaluable** — a supervisor can open a public URL, run the flows, and review the code and docs without paying for anything.

---

## 2. Success Criteria

The project succeeds for evaluation when all of the following are true:

| #   | Criterion                                                               | Evidence                          |
| --- | ----------------------------------------------------------------------- | --------------------------------- |
| 1   | A public demo URL runs on free tiers with no card on file               | Vercel + Render + Neon dashboards |
| 2   | One desk is genuinely configurable in 3D (≥2 properties visibly change) | Live configurator                 |
| 3   | Prices are authoritative, server-side, and in PKR                       | Pricing tests + UI                |
| 4   | A customer can save a design and submit a quote                         | Live flow                         |
| 5   | An admin can review quotes and manage the seeded catalogue              | Live admin flow                   |
| 6   | The AI agent uses real tools and never applies changes without approval | Agent demo + audit log            |
| 7   | The manual experience works with AI disabled or rate-limited            | Toggle provider / force failure   |
| 8   | Tests, seed data, `.env.example`, and docs are committed                | Repository review                 |

Non-goals for evaluation: real payments, real customers, production SLA, multi-tenant SaaS, email delivery, share links.

---

## 3. Scope Freeze

### 3.1 In Scope (P0)

- Public homepage, catalogue, and product detail.
- One fully configurable desk with a free-license GLB and real material/component bindings.
- Server-side configuration validation and PKR pricing.
- Customer registration, login, logout, and account area.
- Save and reopen designs with immutable snapshots.
- Quote request with a frozen snapshot and admin status management.
- Admin product/option/pricing management (seeded catalogue, minimal editor).
- AI Design Agent: six read-only tools, proposal → approval, bounded runs.
- Responsive UI, reduced-motion support, 2D fallback when WebGL fails.
- Structured logs, first-party analytics events, audit records.
- Free-tier deployment and demo documentation.

### 3.2 Deferred (P1 — do not start before all P0 pass)

- Revocable share links for designs.
- Rename, duplicate, delete designs.
- Compare two configurations.
- Catalogue search and filters.
- Email/SMS notifications.
- Visual compatibility-rule builder.
- Streaming agent responses (JSON is acceptable).
- Preset camera angles.

### 3.3 Out of Scope (P2 / future)

- Payments, checkout, orders, invoices.
- Multi-workspace SaaS, billing, team management.
- Custom 3D model authoring or Blender work.
- AR/VR, virtual room placement.
- Multi-agent orchestration, autonomous writes.
- Paid hosting, paid storage, paid monitoring.

---

## 4. Priority Rules

When time runs short, protect work in this order:

1. Configuration validation correctness.
2. Pricing correctness and PKR consistency.
3. One product's real 3D customization.
4. Quote submission and admin review.
5. Constrained, accurate AI agent on real tools.
6. Free-tier deployability.
7. Visual polish and animation.
8. Everything in P1.

Never trade correctness, security, or accessibility for animation.

---

## 5. Milestones

| Milestone                         | Target | Exit condition                                                            |
| --------------------------------- | ------ | ------------------------------------------------------------------------- |
| **M0 — Foundations**              | Day 3  | Repo, CI-less local checks, schema, migrations, seed, auth, admin login   |
| **M1 — Catalogue + Configurator** | Day 9  | Homepage, product page, 3D model with bindings, validation, PKR estimate  |
| **M2 — Persistence + Quotes**     | Day 12 | Save/reopen design, quote request, admin quote review                     |
| **M3 — AI Agent**                 | Day 16 | Groq adapter, six tools, proposal/approval UI, limits, MockProvider tests |
| **M4 — Stabilize + Deploy**       | Day 21 | Tests, a11y/performance pass, free-tier deployment, docs, demo ready      |

Indicative calendar: Day 1 = Wed 16 Dec 2026, Day 21 = Tue 5 Jan 2027. Dates may shift; milestone order may not.

---

## 6. 21-Day Schedule

| Day | Focus                                                                                   | Deliverable                                                                       | Done when                                                             |
| --- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | Requirements review, wireframes, design direction, source free-license model candidates | Scope freeze, page map, UI reference notes, 2–3 candidate GLBs with license notes | Candidates downloaded and opened; license recorded                    |
| 2   | Architecture, DB model, repo setup, env, Groq tool-calling spike                        | pnpm monorepo, Prisma schema, `.env.example`, spike notes                         | `pnpm dev` runs web + API; spike answers "can this model call tools?" |
| 3   | Auth, roles, seed                                                                       | Better Auth in Express, admin seeded, session verified through proxy              | Login/logout works; admin route rejects customer                      |
| 4   | Homepage + catalogue                                                                    | Responsive public discovery                                                       | Homepage renders on mobile; catalogue lists seeded products           |
| 5   | Product detail + ImgBB images                                                           | Product vertical slice                                                            | Detail page shows images, price "from", CTA                           |
| 6   | GLB optimization + viewer                                                               | Static model in `public/models`, orbit/zoom/reset                                 | Model loads, lazy-loaded, fallback works                              |
| 7   | Material/component bindings                                                             | Finish + one structural option visibly change                                     | Toggling options changes the scene                                    |
| 8   | Configuration state + validation                                                        | Zustand store, `/configurations/validate`                                         | Invalid combos blocked with reasons                                   |
| 9   | Pricing service + PKR summary                                                           | Deterministic pricing, breakdown UI                                               | UI total equals server total exactly                                  |
| 10  | Save/reopen designs                                                                     | Snapshot persistence                                                              | Reopen shows identical selections and price                           |
| 11  | Quote workflow                                                                          | `POST /quotes`, customer list                                                     | Quote appears with reference and status                               |
| 12  | Admin product/option/pricing + quote review                                             | Admin screens                                                                     | Admin can change price and move quote status                          |
| 13  | Groq adapter + MockProvider                                                             | `ModelProvider` interface, env wiring                                             | Adapter unit tests pass; mock used in tests                           |
| 14  | Agent tools + authorization                                                             | Six tools, ownership checks                                                       | Agent searches real catalogue and validates                           |
| 15  | Agent preview + approval UI                                                             | Proposal card → apply                                                             | Nothing applies without explicit click                                |
| 16  | History, limits, failure handling                                                       | Run caps, timeouts, rate limits                                                   | Agent degrades cleanly when provider fails                            |
| 17  | Animation + responsive polish                                                           | Motion pass, mobile fixes                                                         | Reduced-motion respected; no layout breakage                          |
| 18  | Security, performance, a11y                                                             | Headers, rate limits, contrast, keyboard                                          | Checklist in `TEST_PLAN`/SRS passes                                   |
| 19  | Test completion                                                                         | Unit, integration, E2E                                                            | All P0 tests green                                                    |
| 20  | Free-tier deployment                                                                    | Vercel + Render + Neon + ImgBB + Groq                                             | Public URL works from a clean browser                                 |
| 21  | Docs, demo rehearsal, buffer                                                            | README, demo script, screenshots                                                  | 7-minute demo runs twice without failure                              |

### Daily discipline

- Start each day by re-reading the day's "done when" column.
- Commit at least once per day with a message naming the requirement ID.
- If a day slips, cut from the bottom of the priority list — never from validation, pricing, or security.
- Do not start P1 work until every P0 acceptance item passes.

---

## 7. Definition of Done (per feature)

A feature is done only when:

- [ ] It matches the SRS requirement ID(s).
- [ ] Server-side validation and authorization exist for any write.
- [ ] Loading, empty, error, and success states exist.
- [ ] It works at 360 px width and on desktop.
- [ ] Keyboard-only use is possible.
- [ ] Reduced-motion mode does not break it.
- [ ] Money is handled in integer paisa and displayed in PKR.
- [ ] A test covers the happy path and at least one failure path.
- [ ] No secret, key, or personal data is logged.
- [ ] It works when the AI provider is unavailable (if it touches the agent).

---

## 8. Demo Script (7 minutes)

Rehearse this exact sequence; it is also the supervisor walkthrough.

1. **Homepage (45 s)** — hero, value cards, categories, "how it works". Mention the free-tier stack.
2. **Catalogue → desk (30 s)** — open the configurable desk.
3. **3D customization (90 s)** - orbit, change finish (Sheesham → walnut), change hardware and storage, show price update in PKR.
4. **Invalid combination (30 s)** — attempt a blocked combination; show the explanation.
5. **Save + quote (60 s)** — save the design, reopen it, submit a quote; show reference and status.
6. **Admin (60 s)** — sign in as seeded admin, change a price, move the quote to "reviewed".
7. **AI agent (90 s)** — ask for a walnut desk under PKR 170,000; show tool-backed proposal, approval step, and that it will not apply without a click.
8. **Resilience (30 s)** — show the 2D fallback and/or the cold-start loading state.

Keep a backup recording and screenshots in case the free tier is cold or rate-limited during review.

---

## 9. Risk Register (delivery view)

| Risk                                 | Trigger                       | Response                                                |
| ------------------------------------ | ----------------------------- | ------------------------------------------------------- |
| Free GLB has no separable parts      | Binding inspection on Day 1–2 | Switch model immediately; restrict exposed options      |
| Groq model cannot tool-call reliably | Day 2 spike                   | Try another free model; keep MockProvider + manual flow |
| Render cold start during demo        | First request after idle      | Warm API 2 minutes before demo; show loading state      |
| Neon quota / resume latency          | Heavy testing                 | Keep seed small; measure warm requests                  |
| 3D too heavy on mobile               | FPS test Day 17               | Compress textures, drop effects, fallback image         |
| Scope creep from P1                  | "Just one more feature"       | Re-read §3.2; log it, do not build it                   |
| Time lost to styling                 | Day 17 overrun                | Freeze visuals; protect tests and deployment            |

Full product risk detail lives in SRS §17.

---

## 10. Change Control

- Any new requirement must be added to the SRS with a priority and a revision-history entry.
- P1 items may only start after all P0 acceptance criteria pass.
- Any paid service proposal is rejected by default; the evaluation build must stay at $0.
- Record decisions in the SRS §19 table rather than in chat history.

---

## 11. Progress Log

### Day 1 — 16 Dec 2026 — complete

- Downloaded and inspected five free-license desk candidates (Poly Haven ×3, Poly Pizza ×2).
- Rejected all Poly Haven scans: single merged mesh / single baked material, so no real configurability.
- Selected **Zsky Executive Desk** (CC-BY 3.0): 2.05 × 0.88 × 1.08 m, 7 drawer meshes, wood + metal materials, 70 KB optimized.
- Verified three representable properties: wood finish (two materials), hardware finish, drawer visibility.
- Retained **Quaternius Desk** (CC0) as backup.
- Added `scripts/fetch-candidates.mjs`, `scripts/fetch-polypizza.mjs`, `scripts/inspect-model.mjs`.
- Evidence: `assets/source/*/source.json`, `inspection.txt`, optimized GLBs; binding map in `docs/3D_ASSET_PLAN.md`.

### Day 2 — 16 Dec 2026 — complete

- Built `scripts/spike-groq.mjs` (live + `--dry-run`) with the four real tool contracts.
- Live result: **3/3 scenarios pass** on `openai/gpt-oss-120b`; design turn 4 tool calls / ~3.3 s; injection refused.
- Finding: Groq free tier allows **10 requests/minute** per model; one agent turn can use 7. Mitigation: per-user limits, `Retry-After` backoff, 6-tool cap.
- Evidence: `docs/spikes/groq-spike-2026-12-16.md`.
- Created the pnpm workspace: `apps/web`, `apps/api`, `packages/contracts`, `packages/database`.
- Added the full Prisma 7 schema and the initial migration (`packages/database/prisma/migrations/20261216000000_init`), generated offline and applied to Neon with `pnpm db:deploy`.
- Added the idempotent seed covering the workspace, admin/demo accounts, hero desk (24 combinations), two showcase products, one design, and two quotes. Two consecutive runs produce identical counts.
- Added shared Zod contracts for money, catalogue, configuration/validation/pricing, designs, quotes, and the six agent tools.
- Added `.env.example`, root scripts, and the Next.js → Express same-origin rewrite.
- Added `pnpm db:verify` (44 read-only assertions): migration applied, option groups limited to `finish`/`hardware`/`storage`, 22 bindings matching the real GLB nodes/materials, snapshot prices recomputed from the catalogue, quote status history, and both seeded passwords verifying through `better-auth`.
- Verified: `pnpm typecheck`, `pnpm build`, `prisma validate`, live migrate + seed + verify against Neon Singapore, and `pnpm dev` with `/api/v1/health` returning `200 { status: "ok", db: "up" }` through the web proxy.
- Neon caveat handled: `prisma migrate dev` needs a shadow database that Neon Free will not create, so the committed migration is applied with `migrate deploy`; an empty `SHADOW_DATABASE_URL` is normalized to `undefined` because Prisma rejects empty strings.

### Day 3 — 16 Dec 2026 — complete

- Mounted Better Auth 1.7.30 inside Express with a RegExp route (`/^\/api\/v1\/auth(?:\/.*)?$/`) **before** `express.json()`, `baseURL` = `BETTER_AUTH_URL` (the web origin), `basePath` = `/api/v1/auth`. Every auth call therefore travels through the existing Next.js rewrite and stays first-party.
- Replaced Better Auth's id generator with `randomUUID()` because `User.id` is a Postgres `uuid`; added a `customSession` plugin that resolves the role from `Membership`, and a `user.create.after` hook that attaches public sign-ups to the demo workspace as `CUSTOMER`.
- Added `requireSession` / `requireAdmin` middleware (401 vs 403), `GET /api/v1/me`, and admin-only `GET /api/v1/admin/overview` with workspace-scoped counters.
- Added `/login`, `/account`, `/admin` pages and a small same-origin `apiFetch` client; the admin page renders the real `403 FORBIDDEN` response for customers.
- Added `pnpm auth:verify` (62 assertions): anonymous 401s, no user enumeration, cookie attributes (`HttpOnly`, `SameSite=Lax`, `Path=/`, no `Secure` on http), persisted session row with IP/user-agent, `/me`, customer 403 vs admin 200, foreign-`Origin` 403, sign-out clears cookie and deletes the row, sign-up → `CUSTOMER` membership, admin counters. Passes against the in-process app and against `--base-url http://localhost:3000` (the proxy path).
- Manual UI pass in a real browser: sign in → `/account` shows `ADMIN` → `/admin` shows the live counters (3 products, 3 published, 1 design, 2 quotes, 1 open) → sign out → sign in as a customer → `/admin` shows the 403 panel → sign out → `/account` shows the signed-out state. No console errors.
- Docs: `API.md` §2 and `ARCHITECTURE.md` §6 now describe what shipped (rewrite proxy, role on `Membership`, `401` vs `403`, cookie flags).
- Finding: Better Auth's `sign-in`/`sign-up` payload includes its own session `token`; `get-session` does not echo it and the cookie stays `HttpOnly`.

### Day 4 — 16 Dec 2026 — complete

- Added the public catalogue endpoint `GET /api/v1/products` (`?category=&limit=&cursor=`) with `Cache-Control: public, max-age=60, stale-while-revalidate=300`. Only `PUBLISHED` rows from the demo workspace are readable, ordering is `createdAt asc, id asc`, and `nextCursor` is an opaque base64url id cursor that returns `400 VALIDATION_ERROR` when malformed or unknown.
- The workspace lookup now lives in `apps/api/src/lib/workspace.ts` and is shared by the catalogue and the role resolver, so "demo workspace" has one definition.
- Rebuilt the web shell on the warm editorial direction: cream canvas, Fraunces display over Inter text via `next/font`, sticky header with a keyboard-dismissable mobile drawer, and a dark footer carrying the Zsky CC-BY 3.0 attribution.
- Homepage sections: hero with the seeded desk preview and a live "from PKR 120,000" read from the API, three value cards, category tiles built from **real** per-category counts, featured pieces, the quote-first workflow, materials the asset can actually represent, and a closing CTA.
- `/collections` is server-rendered (`force-dynamic`, direct `API_ORIGIN` fetch) with category tabs derived from published counts only, an honest empty state for a category with no piece (`storage`), a designed catalogue-error state with a retry button, and `loading.tsx` skeleton. Product cards stay presentational because detail pages arrive on Day 5.
- Added `pnpm catalogue:verify` (46 assertions): reachability, contract validation, seeded order, PKR integer paisa, category filters, `storage` empty, `limit=2` cursor walk with no overlap, malformed/unknown cursor and `limit=101`/`0` rejected, draft and archived rows hidden (created and deleted inside the run), no internal fields leaked, cache header, and an anonymous read that survives a bogus cookie. Passes in-process and through `--base-url http://localhost:3000`.
- Verified in a real browser with Playwright at 360/390/768/1024/1440 px: zero horizontal overflow on `/`, `/collections`, and `/collections?category=desks`; the mobile drawer opens, closes on `Escape`, and lists every link; the Desks tab narrows the grid to one piece. Lighthouse: accessibility/best-practices/SEO all 1.0 on both pages after fixing a `<dl>` grouping and a heading-order skip.
- Gates: `pnpm typecheck`, `pnpm build` (home and collections dynamic, build stays green without a running API), `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 46/46, `pnpm format:check`.

### Day 5 — 16 Dec 2026 — complete

- Hosted images: rendered the seeded illustrations to 1600×1200 PNGs (`pnpm images:render`, Chrome via `playwright-core`, `CHROME_PATH` override) and uploaded them to ImgBB (`pnpm images:upload`). Public URLs are recorded in `assets/product-images/imgbb.json` (delete URLs are deliberately not stored). `pnpm db:seed` now prefers the hosted URL and falls back to the local SVG when the index is absent.
- Added `GET /api/v1/products/:slug`: published-only detail with description, schema version, ordered gallery, model licence/attribution, and option groups. Inactive options are dropped, groups with no active option are omitted, and draft/archived rows return `404 NOT_FOUND`.
- `priceAdjustment` is now a **signed** money delta (`moneyDeltaSchema`) because a cheaper option may subtract from the base; `basePrice` stays non-negative.
- Product page `/products/[slug]`: breadcrumb, gallery, "From PKR …" starting estimate, finish swatches, option groups with their real adjustments, model attribution, and an honest studio-pending panel. Image-only pieces get their own section; unknown slugs render the designed 404 page via `notFound()`.
- Product cards now link to their detail page, the homepage hero uses the hosted desk image, and the collections copy says detail pages are live.
- Verified: `pnpm catalogue:verify` now covers the detail contract too (83 assertions) and passes in-process and through `--base-url http://localhost:3000`. Playwright at 360/390/768/1024/1440 px shows zero overflow and no console/network failures on all three product pages and `/collections`; axe-core reports **0 WCAG A/AA violations** on home, collections (all + filtered), and both desk/chair detail pages at 390 and 1440 px.
- Known, documented Next.js behaviour: with a `loading.tsx` boundary the product 404 streams with a `200` status; the not-found UI and `<meta name="robots" content="noindex">` are still rendered (same in production mode). The rest of the page set returns normal statuses.
- Gates: `pnpm typecheck`, `pnpm build` (7 routes, `/products/[slug]` dynamic), `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm format:check`.

### Day 6 — 16 Dec 2026 — complete

- Added the 3D viewer to the product page (`/products/[slug]` → "Look at it from every side"): a `ModelViewer` wrapper and a lazily imported `DeskCanvas` built with R3F v9, drei, and three 0.187.
- Lazy-loaded: `next/dynamic` with `ssr: false` keeps WebGL out of the server render, and an `IntersectionObserver` (240 px margin) starts the load only when the preview is near the viewport, with a "Load the 3D view" button as the manual path.
- Orbit/zoom/reset: `OrbitControls` with damping (damping is disabled under `prefers-reduced-motion`), a three-quarter camera, floor alignment computed from the GLB bounding box, and contact shadows. Zoom in/out, Reset view, and Show image are real buttons, so the view is usable without dragging.
- Fallbacks: a WebGL probe (context released immediately) shows the product image with an explanation, a React error boundary catches GLB load errors and offers "Try again", and the visitor can switch to the image at any time.
- Verified in production mode: before reaching the preview the page loads **no GLB and no viewer chunk** (the viewer is absent from the initial HTML scripts); scrolling adds two JS chunks and the 70 KB `/models/executive-desk.glb` request. WebGL-disabled and GLB-404 runs both render the image fallback with the right message; the 404 path also shows the retry.
- Verified in a real browser through the browse extension: the desk renders, and Zoom out / Zoom in / Reset view all work.
- Gates: `pnpm typecheck`, `pnpm build`, `pnpm format:check`.

### Day 7 — 16 Dec 2026 — complete

- Material/component bindings are live in the viewer: finish drives **both** wood materials (`WoodExecutiveDesk1` and `Wood1Drawer6_ExecutiveDesk1`), hardware drives the metal material, and storage toggles the `Drawer1–7` meshes (three vs seven drawers), matching the binding map in `docs/3D_ASSET_PLAN.md` §7.
- The scene clones each unique GLB material once (meshes keep sharing), updates colours/roughness in place, and disposes the clones on unmount, so toggling never leaks GPU memory or mutates the cached GLTF.
- `apps/web/lib/desk-materials.ts` is the single web-side source for the material names, drawer nodes, finish/hardware colours and defaults; the static option lists now reuse its swatch colours too.
- The preview card gained a "Try the options" panel built from the real seeded option groups (native radio inputs styled as swatches/pills, fieldset + legend, visible focus ring). Adjustments show the real PKR deltas; the fallback image shows the selected labels as chips.
- Verified in the real browser through the browse extension: walnut/oak recolour the desk, seven vs three drawers change the mesh set, hardware switches, no console errors. Full-width screenshots at each step.
- Gates: `pnpm typecheck`, `pnpm build`, `pnpm format:check`.

### Day 8 — 16 Dec 2026 — complete

- Added `POST /api/v1/configurations/validate` (public, rate-limited): structural checks (unknown group, unknown/inactive option, missing required group, schema-version mismatch), then the declarative `CompatibilityRule` engine (`all[].if/then.deny`, `requires`, and optional dimension limits from `docs/DATA_MODEL.md` §6). Malformed rules are logged and skipped; unknown/draft products return `404`; malformed bodies use the `VALIDATION_ERROR` envelope.
- Added the shared `compatibilityRuleDefinitionSchema` to `packages/contracts`, plus an in-memory fixed-window rate limiter (`RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX`, `RateLimit-*` and `Retry-After` headers).
- The studio preview now runs on a Zustand store (`apps/web/lib/studio-store.ts`): selections, latest-request guarding with `AbortController`, status (`checking`/`valid`/`invalid`/`unavailable`), violations, and the last valid setup for one-click revert. The option panel shows the server status, marks blocked options `aria-invalid`, prints inline reasons, and offers "Back to the last valid setup".
- `pnpm configurations:verify` (48 assertions) covers the valid default, representative combinations, every structural violation, inactive options, unknown/draft products, malformed JSON, real deny/requires/dimension rules (created and deleted inside the run), inactive and malformed rules, and the limiter itself. Passes in-process and through `--base-url http://localhost:3000`.
- Browser pass: status is "Checked by the server" on load and after changes; an intercepted `400` shows the inline reason, `aria-invalid`, and the revert button restores the last valid selection.
- Known upstream warning: `@react-three/fiber` 9.8.2 (the latest release) still constructs `THREE.Clock`, which three 0.187 deprecates in favour of `THREE.Timer`. It is dev-only noise from the library; the alternatives are pinning three backwards or patching `node_modules`, so it is left as is.
- Gates: `pnpm typecheck`, `pnpm build`, `pnpm catalogue:verify` 83/83, `pnpm auth:verify` 62/62, `pnpm configurations:verify` 48/48, `pnpm format:check`.

### Day 9 — 17 Dec 2026 — complete

- Added `POST /api/v1/pricing/estimate` (public, rate-limited, `no-store`): it validates first through the Day 8 engine, then prices deterministically as `Product.basePriceMinor + Σ selected Option.priceAdjustmentMinor` under the active `base_plus_options` `PriceRule`. When several rules are active the highest version wins and is echoed as `priceRuleVersion`. Adjustments are labelled `<group label>: <option label>` in catalogue order, zero adjustments are omitted, and every amount is signed integer paisa.
- Invalid configurations return `400 { valid: false, violations }` (the validate shape) so the studio gets validity and price in one round trip; malformed bodies use the `VALIDATION_ERROR` envelope; unknown/draft products are `404`; a product without an active price rule is `409 CONFLICT`; a corrupt rule that would produce a negative total is refused rather than clamped.
- The studio store now calls the estimate endpoint instead of validate-then-price, keeps `lastValid = { selections, estimate }` for one-click revert, clears the estimate rather than showing a stale number for different selections, and still guards concurrent requests with `AbortController`.
- New `PriceSummary` in the preview card: base price, each adjustment, the total, an "Estimate" label, a polite `aria-live` total, a pending style while the server confirms, and the quote-process disclaimer. The browser never sums prices - every number displayed is the server's.
- `pnpm pricing:verify` (44 assertions): default and canonical PKR 162,000 totals, all 24 seeded combinations against an independent database sum, determinism, client-supplied money ignored, agreement with the seeded snapshot total, invalid/malformed/unknown/draft/schema-mismatch paths, a temporary negative adjustment, a temporary v2 rule, and the missing-rule `409`.
- Verified in the in-app browser: the summary updates on each option change and its total equals the estimate response exactly.
- Gates: `pnpm typecheck`, `pnpm build`, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm format:check`.

### Day 10 — 17 Dec 2026 — complete

- Added the customer design routes (`POST /api/v1/me/designs`, `GET /api/v1/me/designs`, `GET /api/v1/me/designs/:id`, all session-gated): saving validates and prices again through the Day 9 service, then inserts the `Design`, its `DesignSnapshot` and `currentSnapshotId` in one transaction. The snapshot stores the normalized configuration, the full price breakdown and the rule version (`docs/DATA_MODEL.md` §7).
- Invalid configurations return `400 { valid: false, violations }` and persist nothing; unknown/draft products are `404`; another customer's design is `404` rather than `403`, so ids cannot be probed (FR-DESIGN-06). The list is cursor-paginated and carries `productSlug` so the account area can link back into the studio.
- Contracts gained `snapshotPriceSchema` (an estimate without `pricedAt`, so snapshots stay readable as the estimate contract evolves) and `productSlug` on the design summary.
- Studio: "Save design" (optional name) in the price summary, with pending/saved/error states and a sign-in path on `401`. `/account/designs` lists the customer's designs, `/account/designs/[id]` reopens one with its frozen options and captured price, and "Continue in the studio" opens `/products/[slug]?design=<id>`, applies the snapshot's selections and re-checks them with the server.
- `pnpm designs:verify` (56 assertions): `401`s, the save contract, the persisted snapshot row, exact equality between the saved and live estimate, reopen equality, default and custom names, an invalid save that persists nothing, unknown/draft products, non-uuid and random ids, the admin unable to read the customer's design, cursor pagination and its rejection paths. Passes in-process and through `--base-url http://localhost:3000`.
- Browser pass: signed in as the demo customer, configured walnut/brushed steel/seven drawers, saved "Browser check desk", saw it listed at PKR 166,000, reopened it from the account area and continued in the studio - selections and total identical, no console errors.
- Gates: `pnpm typecheck`, `pnpm build` (now includes `/account/designs` and `/account/designs/[id]`), `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm format:check`.

### Day 11 — 17 Dec 2026 — complete

- Added the quote workflow routes (`POST /api/v1/quotes`, `GET /api/v1/me/quotes`, `GET /api/v1/me/quotes/:id`, all session-gated): `POST` requires `Idempotency-Key` scoped per customer, verifies the snapshot belongs to the caller, allocates the next `FG-<year>-<sequence>` reference, and writes the `QuoteRequest` plus its first `QuoteStatusHistory` (`SUBMITTED`) row in one transaction. Replays return `200` with the original quote.
- Contracts: `idempotencyKeySchema`, `quoteStatusEventSchema`, and `price` + `statusHistory` on `quoteDetailSchema` (the frozen estimate breakdown and the customer-visible status timeline, with no internal actor ids).
- Studio: a two-step "Request a quote" form in the price summary (details → review → explicit "Submit quote request"). It freezes the current configuration through an existing design snapshot when the selections still match a completed save, mints one idempotency key per attempt, and shows the reference and status in an in-app confirmation (FR-NOTIFY-01). `/account/quotes` lists the customer's requests, `/account/quotes/[id]` shows contact, notes, captured estimate and status history.
- `pnpm quotes:verify` (116 assertions): `401`s, missing/malformed `Idempotency-Key`, invalid body fields, snapshot ownership, `201` submission contract and persisted row, reference sequence, same-key replay (`200`, original quote even after edits), per-customer key namespacing, list ordering/scoping, cursor pagination and its rejection paths, detail, status history, frozen estimate equality and cross-customer `404`s. Passes in-process and through `--base-url http://localhost:3000`.
- Browser pass: signed in as the demo customer, chose walnut/brass/seven drawers (PKR 162,000), submitted a quote request, saw `FG-2026-0003` with status `SUBMITTED` in the confirmation, in `/account/quotes` and on its detail page, with no console errors; test rows removed afterwards.
- Gates: `pnpm typecheck`, `pnpm build` (now includes `/account/quotes` and `/account/quotes/[id]`), `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm format:check`.

### Day 12 — 17 Dec 2026 — complete

- Added the admin workspace API (`apps/api/src/routes/admin.ts`, schemas in `packages/contracts/src/admin.ts`, all routes behind `requireSession` + `requireAdmin`): `GET /api/v1/admin/overview`, `GET /api/v1/admin/analytics/summary` (`quotesByStatus`, `openQuotes`, `quotesLast7Days`, design/product/customer counts), `GET/POST /api/v1/admin/products`, `PATCH /api/v1/admin/products/:id`, `POST /api/v1/admin/products/:id/publish`, `POST /api/v1/admin/products/:id/option-groups`, `PATCH /api/v1/admin/option-groups/:id`, `POST /api/v1/admin/option-groups/:id/options`, `PATCH /api/v1/admin/options/:id`, `GET /api/v1/admin/quotes` (`?status=&limit=&cursor=`), `GET /api/v1/admin/quotes/:id`, and `PATCH /api/v1/admin/quotes/:id/status`.
- Product writes validate slugs, option keys, and image URLs (ImgBB direct links or bundled `/fallback/*.svg` only). New products start `DRAFT` with an active `base_plus_options` rule at version 1; changing a base price increments the active rule version and rewrites its definition. Option adjustments are signed integer paisa, and an adjustment that could drive the worst-case total below zero returns `400 VALIDATION_ERROR`. Duplicate slugs/group keys/option keys return `409 CONFLICT`. Every successful admin write records an `AuditLog` entry in the same transaction (`product.create`, `product.update`, `product.publish`, `product.unpublish`, `product.archive`, `option_group.create`, `option_group.update`, `option.create`, `option.update`, `quote.status_change`), and publishing is idempotent.
- Quote review: the admin queue lists workspace quotes with customer name/email and totals, filters by status, and paginates with an opaque cursor scoped to the active filter. Detail adds contact, notes, the frozen estimate breakdown with its pricing rule version, and status history. `PATCH .../status` follows `QUOTE_TRANSITIONS`; invalid edges return `409 CONFLICT` and write nothing. Valid transitions use a conditional update guard and append `QuoteStatusHistory` plus the audit entry in one transaction; customer `GET /api/v1/me/quotes/:id` immediately reflects the new status and note. Frozen quote prices are not rewritten when catalogue prices change later.
- Web `/admin` (`admin-panel.tsx`, `admin-products.tsx`, `admin-quotes.tsx`, `lib/admin-money.ts`): auth gate with signed-out prompt and a clear `403` explanation for customers, workspace overview cards, product management (create draft, edit details/base price/image, publish/unpublish/archive), option group/option editing with exact PKR ↔ integer paisa parsing (no floats), and a quote review queue with status filter, cursor "Load more", detail panel, transition buttons from `QUOTE_TRANSITIONS`, an optional note, and inline conflict/validation errors.
- `pnpm admin:verify` (292 assertions): every admin route returns `401` anonymously and `403` for a signed-in customer; overview/analytics consistency; product validation (slug, negative/non-integer price, image allowlist, duplicates), create/update, price rule version bump + definition rewrite, publish/unpublish/archive lifecycle and public visibility, audit metadata; option group/option CRUD, duplicates, worst-case negative guard leaving no writes/audit, inactive options; repricing the seeded desk changes `/pricing/estimate` but not a submitted quote's frozen snapshot; admin queue filtering, cursor pagination and rejection paths, detail contract; all invalid transitions `409` with no history/audit side effects; valid transitions across both seeded paths with history, audit, and customer-visible status; cleanup restores the seeded desk price/rule version/option values and removes created rows and audit entries. Passes in-process and through `--base-url http://localhost:3000`.
- Live browser pass: as the signed-in demo customer, `/admin` showed the `403 FORBIDDEN` role-boundary screen; signed in as the seeded admin to open the dashboard; changed Executive Desk base price `PKR 120,000 → PKR 121,000` and saw the save notice plus server state (rule v2, audit entry, public product price `121,000`); opened `FG-2026-0001`, moved it `SUBMITTED → UNDER_REVIEW` with a note, then confirmed as the customer that `/account/quotes/[id]` showed the new status and note while its frozen estimate stayed `PKR 162,000` under rule v1. Restored the seeded desk price/rule and quote status/history and removed browser-pass audit rows afterwards. No console errors beyond expected `403` responses for the customer probe.
- Note for verification through the proxy: the public validate/estimate endpoints share a per-IP `RATE_LIMIT_MAX=60` / 5-minute window on a long-running server, so rate-heavy suites run back-to-back can hit `429`; run them against a fresh `pnpm dev` or wait for the window.
- Gates: `pnpm typecheck`, `pnpm build` (includes `/admin`), `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm admin:verify` 292/292, `pnpm format:check`.

### Day 13 — 17 Dec 2026 — complete

- Added the AI provider boundary in `apps/api/src/agent`: `ModelProvider` interface and `ProviderError` (`provider.ts`), `GroqProvider` (`groq-provider.ts`), deterministic `MockProvider` (`mock-provider.ts`), pure `selectProvider()` (`select-provider.ts`), and the memoized env-wired `resolveAgentProvider()` (`index.ts`).
- `GroqProvider` speaks the OpenAI-compatible `POST /chat/completions` shape with `tools` / `tool_choice: "auto"`, temperature 0.2, a 1,024-token default (clamped 1-4,096), and a 20 s abortable timeout. Responses normalize into `message` or `tool_calls` with parsed JSON arguments and usage; failures normalize into `ProviderError` kinds (`rate_limit` with `Retry-After` seconds or HTTP-date, `auth`, `server`, `timeout`, `aborted`, `network`, `malformed`) whose messages never contain the API key or the raw upstream body.
- `MockProvider` is offline and deterministic (scripted responses with function entries, recorded requests, `"Mock response."` fallback) and never calls `fetch`, even when `GROQ_API_KEY` is set.
- Env wiring: `env.ts` reads `AI_PROVIDER` (`groq` default, `mock` for offline, anything else disables), `GROQ_API_KEY`, `GROQ_MODEL` (default `openai/gpt-oss-120b`), `GROQ_BASE_URL`, `AGENT_TIMEOUT_MS` (20000) and `AGENT_MAX_OUTPUT_TOKENS` (1024); `.env.example` documents them. A missing key degrades to `{ enabled: false, reason: "missing_key" }` instead of crashing the API.
- Added `pnpm test:agent` (Node's built-in test runner via `tsx --test`; 31 tests in `apps/api/src/agent/*.test.ts`): request shape and headers, message/tool-call normalization, wire round-trip, malformed arguments/messages, 429 with both `Retry-After` forms, 401/403/5xx/timeout/abort/network failures, key redaction, token/temperature clamping, selection rules, and the mock's no-network guarantee.
- Live adapter smoke against Groq: one real turn returned a `search_products` tool call in 742 ms with usage mapped; `AI_PROVIDER=mock` and a disabled mode selected the expected states. Observation for Day 14: the model passed `170000` for a field named `maxPriceMinor`, so tool schemas must state the paisa unit explicitly.
- Gates: `pnpm test:agent` 31/31, `pnpm typecheck`, `pnpm build`, `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm admin:verify` 292/292, `pnpm format:check`.

### Day 14 — 17 Dec 2026 — complete

- Implemented the six read-only agent tools in `apps/api/src/agent/tool-definitions.ts` (pure metadata) and `tools.ts` (DB/services): `search_products`, `get_product_configuration_schema`, `get_option_details`, `validate_configuration`, `calculate_estimate`, `prepare_configuration_preview`. Every tool re-validates arguments with its strict Zod schema (no unknown fields, integer paisa) and publishes a JSON Schema generated from the same Zod schema; tool descriptions state the paisa unit explicitly (`PKR 170,000 = 17000000`) to fix the Day 13 live-model finding.
- Scoping and projection: all lookups filter by `workspaceId` from the verified caller context plus `status: PUBLISHED`, so draft and other-workspace products return `PRODUCT_NOT_FOUND`; results expose only minimal UI/model fields (no workspace ids, admin flags, or internal option ids) with catalogue text sanitized and bounded. Validation/pricing delegate to the existing authoritative services; `calculate_estimate` and `prepare_configuration_preview` validate first and return `valid: false` with violations and no total for invalid input (`OPTION_NOT_AVAILABLE` for unknown options). A preview becomes a proposal with `requiresUserApproval: true` and persists nothing.
- Added the bounded run loop (`run-loop.ts`): system prompt (docs §6 rules plus paisa/preview guidance), tool round-trips with grouped tool messages, 6-tool-call cap, 2 invalid/denied retries, 30 s turn timeout, caller abort/cancel, provider usage aggregation, preview → proposal extraction, and safe mapping of provider failures to fixed messages. Unknown/write tool names are denied with `TOOL_NOT_ALLOWED` and logged as `status: "denied"`; unexpected tool failures become `TOOL_FAILED`.
- Added the agent service (`agent-service.ts`) and routes (`routes/agent.ts`, wired in `routes/index.ts`): `POST /api/v1/agent/conversations`, `GET /api/v1/agent/conversations/:id`, `POST /api/v1/agent/conversations/:id/messages`, `POST /api/v1/agent/runs/:id/cancel`. The service persists the user message, `AgentRun` (status/provider/model/usage/errorCode), and one `AgentToolCall` per tool call (sanitized tool name, status, SHA-256 input hash, bounded summary, duration); a failed provider call stores `FAILED` and returns `502 PROVIDER_ERROR` with no assistant message; a disabled provider returns `503 SERVICE_UNAVAILABLE`. Cancellation aborts the active run via an in-process controller map and returns `200 { status: "CANCELLED" }`; cancelling a finished run is `409`.
- Authorization: refactored `middleware/auth.ts` to share a session resolver and added `optionalSession` so guests can use the agent. Signed-in conversations are owned by `userId` in the caller's membership workspace; guest conversations are owned by an HMAC-SHA256 signed `fg_agent_guest` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/api/v1/agent`, up to 8 tokens, `Secure` in production) with no schema migration. Missing, cross-user, cross-guest, and admin-on-customer (and vice versa) reads/writes/cancels all return `404 NOT_FOUND`.
- Contracts (`packages/contracts/src/agent.ts`): strict tool input schemas, stable error codes, `agentPreviewSchema` with labelled selections and estimate, proposal `requiresUserApproval: true`, conversation create/detail schemas, message response (`runId`, `status`, `message`, `proposal`, `preview`, `toolCalls`, optional `estimate`), strict message request, and cancel response. Added `AGENT_TURN_TIMEOUT_MS=30000` to `env.ts` / `.env.example`.
- Added `pnpm agent:verify` (306 assertions) using a scripted offline `MockProvider` in-process plus direct tool calls against real Neon seed data: full 6-tool turn ending at exactly PKR 162,000 (`16,200,000` paisa) agreeing with the pricing service; draft/other-workspace scoping; projection/leak checks; temporary compatibility rule handling; invalid option/pricing refusal; write-tool denial and invalid-argument retries + cap; 7-call cap; provider failure `502`; disabled provider `503`; cancellation of a hanging run; `AgentToolCall` hashes/statuses/durations; guest cookie attributes and guest/customer/admin isolation; no design/quote/price mutation. Cleanup removes all created rows and the temporary workspace/product/rule in `finally`.
- Added offline unit tests (`tool-definitions.test.ts`, `run-loop.test.ts`), bringing `pnpm test:agent` to 50 tests; `.prettierignore` now excludes the Next-generated `apps/web/next-env.d.ts`.
- Gates: `pnpm test:agent` 50/50, `pnpm typecheck`, `pnpm build`, `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm admin:verify` 292/292, `pnpm agent:verify` 306/306, `pnpm format:check`.

### Day 15 — 17 Dec 2026 — complete

- Added the configurator agent panel in `apps/web/components/studio/agent-panel.tsx` (mounted under `PriceSummary` in `model-viewer.tsx` when the product has option groups) and client helpers in `apps/web/lib/agent.ts`: lazy conversation creation on first send, follow-up reuse, pending spinner with client-side **Cancel request** (aborts the fetch and restores the brief, leaving the studio untouched), accessible show/hide toggle, example brief chips (fill only), Ctrl/Cmd+Enter send, inline conversation bubbles, and an expandable tool-call trace with friendly labels, statuses, and durations.
- Proposal preview card renders only the server-validated preview: labelled `groupLabel: optionLabel` selections, PKR adjustments via `formatPkr`/`formatAdjustment`, base price, server estimated total, pricing rule version, a `Preview only` badge, and an explicit note that nothing is applied, saved, or quoted until **Apply configuration** is pressed. Nothing mutates the studio while rendering; the click handler verifies the preview's `productId` and `schemaVersion` match the current page, then calls the new `applyProposal(selections)` store action (`studio-store.ts`), which aborts in-flight validation, sets the selections, and revalidates/re-prices through the existing `POST /api/v1/pricing/estimate` path (no design or quote writes). Applied state is tracked per message and requires matching selections, so later manual edits re-enable Apply. Previews for another product show an explanatory link to `/products/[slug]` with no Apply button; schema-version mismatches show a reload note.
- Failure UX per docs/AI_AGENT §10: 429 shows the busy message with Retry; 502 `PROVIDER_ERROR` shows a non-blocking banner with no proposal card; 503 disables the panel input/submit with an explanatory note; retries reuse the conversation and do not duplicate the user bubble; `LIMIT_REACHED`/`CANCELLED` render as assistant messages with status badges (`Stopped at the limit`, `Cancelled`); network/parse failures show retryable notices. Manual options remain usable while the panel is pending, failed, disabled, or hidden.
- Groq free-tier fix from the live pass: the free tier allows 8,000 TPM, and a 4-5 call turn exceeded it. Provider-facing JSON schemas are now compacted in `tool-definitions.ts` (dropping UUID regexes and numeric bounds that Zod still enforces), the system prompt steers the short `search → schema → preview → answer` path, and `search_products` splits the query into terms that match product text, active option keys, and option labels (`tools.ts`), so "walnut seven drawers" finds the desk in one call. Added 2 assertions in `verify-agent.ts` for option-label keyword matching (`agent:verify` 306 → 308).
- Added `scripts/verify-agent-ui.mjs` + root `pnpm agent-ui:verify` (54 assertions): real Chrome via `playwright-core` against a running `pnpm dev` on `http://localhost:3000`, intercepting only `/api/v1/agent/**` with contract-valid fixtures while exercising the real catalogue, 3D studio, and pricing API. Covers proposal preview before/after Apply (`PKR 120,000 → PKR 162,000` with radios checked and one server re-price), conversation create body/reuse, other-product preview rejection with no Apply, hide/reopen keeping the conversation and manual pricing, 429/502/`LIMIT_REACHED`, 503 disabled state with working manual configurator, client cancel restoring the brief, example brief fill-only, 390 px mobile overflow, no design/quote writes, and no page errors.
- Live browser pass against the real Groq provider through the dev stack: "A walnut desk with seven drawers under PKR 170,000." returned a completed proposal with three tool calls; the card showed Wood finish: Walnut (+ PKR 18,000), Hardware: Brass (Included), Storage: Seven drawers (+ PKR 24,000), base `PKR 120,000`, estimated total `PKR 162,000`; the studio stayed at `PKR 120,000` with sheesham/three drawers selected until **Apply configuration**, then updated to walnut/brass/seven drawers and the server estimate `PKR 162,000`, with the button showing `Applied to the configurator` and no page errors. Both test guest conversations were removed afterwards.
- Updated docs (`docs/AI_AGENT.md` §4.4 + checklist, `docs/API.md` §7, `AGENTS.md`) and added the `src/agent-panel`/`data-price-*` verification hooks.
- Gates: `pnpm test:agent` 50/50, `pnpm typecheck`, `pnpm build`, `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm admin:verify` 292/292, `pnpm agent:verify` 308/308, `pnpm agent-ui:verify` 54/54, `pnpm format:check`.

### Day 16 — 18 Dec 2026 — complete

- Added conversation history to the API: `GET /api/v1/agent/conversations` (own recent conversations, newest first, optional `productId` filter, `limit` 1-20 default 5, minimal summaries `{ id, productId, createdAt, messageCount, lastMessageAt }`, no message content) and `DELETE /api/v1/agent/conversations/:id` (owner-only `204`, cascade to messages/runs/tool calls, guest cookie token removed). Detail messages now include the stored nullable `preview` alongside `proposal`, so reopening a conversation restores the preview card. Customers are scoped by `userId` + workspace, guests by valid signed cookie tokens; foreign/missing ids return `404 NOT_FOUND`. Contracts: `agentConversationSummarySchema`, `agentConversationListResponseSchema`, `agentConversationListQuerySchema`, and nullable `preview` on `agentConversationMessageSchema`.
- Added one active run per conversation: `agent-service.ts` checks for a `RUNNING` row before loading history and returns `409 CONFLICT` with a safe message without storing a message or run; a stale `RUNNING` row older than the turn timeout + 30 s is retired as `FAILED`/`STALE_RUN`. Run-loop caps/timeout/cancel and provider failure mapping from Day 14 remain unchanged.
- Added agent rate limiting (`middleware/rate-limit.ts`): shared fixed-window `enforce()`; `agentRateLimit()` runs after `optionalSession` on conversation create and message routes with separate buckets from the public limiter — signed-in customers `AGENT_RATE_LIMIT_MAX=10` per `AGENT_RATE_LIMIT_WINDOW_MS=300000`, guests `AGENT_RATE_LIMIT_IP_MAX=20` per IP. Exceeding returns `429 RATE_LIMITED` with `RateLimit-*`, `Retry-After`, and the busy message before validation or DB writes. Added env vars to `env.ts` / `.env.example` and `resetAgentRateLimits()` for in-process suites.
- Added the studio history UI in `agent-panel.tsx`: collapsed **Earlier conversations (N)** section scoped to the product, rows with `en-PK` date and message count, **Open** restores messages + preview/proposal and reuses the conversation id for follow-ups, **New conversation** clears the panel while keeping the list, **Delete** requires inline confirmation and calls `DELETE` (removing the open conversation if it was the one deleted), list refreshes after a completed reply. List/detail/delete failures stay local to the history section and never disable the panel or manual configurator; restored proposals still apply only on an explicit **Apply configuration** click.
- Verification: added `apps/api/src/agent/agent-rate-limit.test.ts` (5 tests) to `pnpm test:agent` (50 → 55). Extended `verify-agent.ts` (308 → 359 in-process; 195 through `--base-url`) with history listing/filter/limit validation, guest/customer isolation, delete ownership/`204`/list removal, detail preview parity, concurrent run `409` with no extra message/run, per-user 10-message window (11th `429`) and guest-IP 20-request window (21st `429`), with rate-limit resets between in-process sections. Extended `scripts/verify-agent-ui.mjs` (54 → 65 assertions) with the history reopen/continue/new/inline-delete flow and no design/quote writes.
- Updated docs (`docs/API.md` §7, `docs/AI_AGENT.md` §4.5/§5/§10/§11/§12, `AGENTS.md`).
- Gates: `pnpm test:agent` 55/55, `pnpm typecheck`, `pnpm build`, `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm admin:verify` 292/292, `pnpm agent:verify` 359/359, `pnpm agent-ui:verify` 65/65, `pnpm format:check`.

### Day 17 — 18 Dec 2026 — complete

- Added the shared motion system in `apps/web/app/globals.css`: keyframes `fg-enter` (fade + 8 px rise, 300 ms), `fg-card-in` (250 ms with `animation-delay: calc(var(--stagger, 0) * 40ms)`), `fg-swatch-pop` (scale 1 → 1.04 → 1, 160 ms), `fg-price-in` (fade/slide, 180 ms), `fg-proposal-in` (slide up + fade, 260 ms), `fg-panel-in` (280 ms), `fg-viewer-in` (400 ms), plus utilities `.motion-page`, `.motion-card`, `.motion-swatch`, `.motion-price`, `.motion-proposal`, `.motion-panel`, `.motion-viewer`, and `.motion-hover-lift`. All animations use `backwards` fill so content is visible by default and no transform lingers after the intro.
- Applied motion to the page shell (`apps/web/app/template.tsx` wraps every route in `.motion-page`), home hero/category/value/featured/material/step cards (staggered), collections grid (indexed stagger), product cards (hover lift on fine pointers), product gallery hover zoom, header mobile drawer, studio price total (`key={totalMinor}`), selected swatch, model loading skeleton crossfade, agent proposal card/body, quote form phases, and the designs/quotes/admin/login/account cards.
- `prefers-reduced-motion: reduce` disables every motion utility (`animation: none`, `transform: none`), forces animation/transition durations to ~0 ms/delays to 0, and sets `scroll-behavior: auto`; state changes stay instant and visible.
- Responsive and touch-target polish: section padding is `px-4 sm:px-6` on public/account/admin pages; header, footer, gallery, studio controls, price summary, quote form, agent panel, auth, designs, quotes and admin controls use `min-h-11`/`min-w-11` (≥ 44 px); admin checkboxes sit inside `min-h-11` labels; quote/form links are 44 px; login/account/api-status were migrated from the legacy stone palette to the warm theme tokens; home/collections stale Day-4 copy was replaced.
- 3D performance (SRS §7.5, NFR-PERF-05/06): `DeskCanvas` now renders on demand (`frameloop="demand"`, damping off) and invalidates on orbit, zoom/reset/2D toggle, model ready, option and dimension changes. `detectLowPower()` (narrow/touch viewport, ≤ 4 cores or ≤ 4 GB) drops to dpr ≤ 1.25, no antialias, no shadow map and no `ContactShadows`; full quality keeps dpr ≤ 1.75, percentage shadows and 1024 shadow map. Quality is exposed as `data-render-quality` / `data-frameloop`. Idle draw calls measured at 0 on desktop and mobile; zoom/reset/option/drag each request renders and return to idle. The 3D canvas carries `role="img"` + a descriptive `aria-label`, and the 2D toggle labels are "Use 2D view"/"Use 3D view".
- Added `scripts/verify-ui.mjs` + root `pnpm ui:verify` (325 assertions, real Chrome/Edge via `playwright-core` against `pnpm dev`): 360/390/768/1024/1440 px audit of `/`, `/collections`, filtered collections, three product pages, `/login`, `/account`, `/admin` and the 404 page (no horizontal overflow, exactly one `h1`, ≥ 44×44 touch targets, no page errors); motion keyframes/durations/stagger/hover-lift; reduced-motion equivalence (page/cards/price/swatch/proposal hidden transforms, instant transitions, visible content); mobile drawer open/Escape/navigate and 44 px links; skeleton crossfade, canvas `role="img"` + text alternative, demand rendering (0 idle draws), zoom/option renders, price + swatch motion, 2D fallback + return; agent proposal motion with no writes; quote form panel motion and 44 px inputs; signed-in customer/admin layouts at every width.
- Updated docs (`docs/UI_UX_PLAN.md` §7/§8/§11, `AGENTS.md`).
- Gates: `pnpm typecheck`, `pnpm test:agent` 55/55, `pnpm build`, `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm admin:verify` 292/292, `pnpm agent:verify` 359/359, `pnpm agent:verify --base-url http://localhost:3000`, `pnpm agent-ui:verify` 65/65, `pnpm ui:verify` 325/325, `pnpm format:check`.

### Day 18 — 18 Dec 2026 — complete

- Security (SRS §11.1, §12.1, Deployment §11):
  - Tightened API security headers in `apps/api/src/app.ts` for a JSON-only service: Helmet CSP `default-src, base-uri, form-action, frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, COOP, no `x-powered-by`, no CORS wildcard. `trust proxy` is pinned to one hop so `req.ip` cannot be spoofed through `X-Forwarded-For`.
  - Added `sameOriginGuard` (`apps/api/src/middleware/csrf.ts`) before auth/business routes: unsafe methods reject present foreign/`null` Origin or Referer and `Sec-Fetch-Site` other than `same-origin`/`none`; cookie-bearing mutations without Origin are refused `403 FORBIDDEN`; no-Origin/no-cookie clients (curl, verification scripts) still work.
  - Added a dedicated per-IP credential limiter before Better Auth (`authRateLimit` in `apps/api/src/middleware/rate-limit.ts`): sign-in and sign-up share a 5-minute window (`AUTH_RATE_LIMIT_WINDOW_MS=300000`, `AUTH_RATE_LIMIT_MAX=20`), separate buckets from public/agent limits, `429 RATE_LIMITED` with `Retry-After`; `resetAuthRateLimits()` test hook.
  - Web security headers and a route-wide CSP in `apps/web/next.config.ts`: production only self scripts/styles (`'unsafe-inline'` for the App Router), self/data/blob/`https://i.ibb.co` images, self/data fonts, self connect, no objects/frames/media, `frame-ancestors 'none'`, `form-action 'self'`, HSTS + `upgrade-insecure-requests` only in production, no `x-powered-by`; dev relaxes only eval/HMR websocket.
  - Logger redaction now also covers `*.secret`, `*.apiKey`, `*.api_key` (cookies/authorization/password/token were already redacted).
  - Added a pnpm override `effect: 3.22.1` for GHSA-7589-6fvf-x4pw; `pnpm audit --prod --audit-level high` (`pnpm security:audit`) reports no known vulnerabilities.
  - Added `apps/api/scripts/verify-security.ts` + `pnpm security:verify` (124 checks): API headers/CSP, error envelope without internals, CSRF origin cases (foreign, `null`, cookie mutation without Origin, no-cookie clients, same-origin pass), auth limiter 429 window and reset, session cookie `HttpOnly`/`SameSite=Lax`/`Path=/` (and `Secure` in production) with sign-out invalidation, stored passwords hashed (not plaintext), admin membership, external media URL allowlist (ImgBB/fallback only) and admin rejection of other URLs, `.env.example` names-only/tracked-secret hygiene, client-bundle secret value/name scan over the built `.next/static`, and warm API p95 latency.
- Performance (SRS §11.3, NFR-PERF-01/02/03/04/06):
  - Homepage now fetches only `limit=3` catalogue products instead of 100; hero/primary gallery images are eager with `fetchPriority="high"`, `decoding="async"`, explicit `1600x1200`; card/thumbnail images lazy with dimensions. LCP element on the warm homepage measured ~628-680 ms (NFR-PERF-01 ≤ 2.5 s).
  - The studio AI assistant (`AgentPanel`) is a separate client chunk loaded with `next/dynamic ssr:false` and a status-labelled skeleton; the 3D canvas stays lazy via `IntersectionObserver`, and the homepage never requests a `.glb` or the agent API. The 3D model URL is checked with `HEAD` before mounting WebGL; a failed load goes straight to the 2D fallback with no uncaught error, while options/pricing stay usable (NFR-PERF-02/06).
  - `getDefaultWorkspaceId()` caches the seeded workspace id for 5 minutes (`resetWorkspaceCache()` test hook, missing workspace not cached). Validation and pricing share one product read model (`resolveConfigurationValidation` in `apps/api/src/services/validation.ts`, selecting active option groups/options, rules and the latest active `base_plus_options` price rule once); `estimateConfigurationPrice` no longer re-queries workspace/product. Warm p95 measured through the proxy: catalogue ~150 ms, product ~225 ms, validation ~218 ms, pricing ~219 ms (NFR-PERF-03/04).
- Accessibility (WCAG 2.2 AA, SRS §14.4):
  - Login form fields mark `aria-invalid`, link `aria-describedby` to the `role="alert"` error, and placeholders use the muted text token; admin product/quote inputs and the agent/quote textareas get visible `focus-visible` rings and full-contrast placeholders; studio option chips keep radio semantics and keyboard (Space) selection with a visible focus ring.
  - Mobile drawer closes on Escape and returns focus to the Menu button (`site-header.tsx`); skip link, landmarks, single `h1`, `lang="en-PK"` and reduced-motion visibility verified on every route.
  - Added `scripts/verify-a11y.mjs` + root `pnpm a11y:verify` (`axe-core@4.14.1` + `playwright-core`, 103 checks against `pnpm dev`): axe WCAG 2.0/2.1/2.2 A/AA + best-practice on all public routes at 360/768/1440 px, signed-in customer `/account*` and admin `/admin` audits when seeded passwords exist, reduced-motion audit, skip link/focus ring/drawer focus return/login error association/keyboard pricing, web CSP/security headers, warm LCP and lazy-loading network assertions, slow-model usability and failed-model 2D fallback.
- Gates: `pnpm typecheck`, `pnpm test:agent` 55/55, `pnpm security:audit`, `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm admin:verify` 292/292, `pnpm agent:verify` 359/359, `pnpm agent:verify --base-url http://localhost:3000` 195/195, `pnpm security:verify` (in-process + `--base-url` 123/123), `pnpm agent-ui:verify` 65/65, `pnpm ui:verify` 325/325, `pnpm a11y:verify` 103/103, `pnpm build`, `pnpm format:check`.

### Day 19 - 18 Dec 2026 - complete

- Unit tests (SRS 14.1): added `apps/api/src/contracts.test.ts` (configuration/money schemas, `formatPkr` PKR-only output, the quote transition graph, status-update and contact normalization), `apps/api/src/services/validation.test.ts` (unknown groups/options, required groups, deny/requires rules, malformed rules ignored, dimension min/max/step/omission, schema mismatch, catalogue-order normalization) and `apps/api/src/services/pricing.test.ts` (integer paisa sum, zero adjustments, determinism and active rule version, negative adjustment and negative-total guard, missing rule `409`, non-PKR rejection). Extracted the pure `calculateEstimate(product, normalized, pricedAt)` from `estimateConfigurationPrice` so the arithmetic is testable without the database; `pnpm test` now runs 112 tests (`pnpm test:agent` 86).
- AI regression set (SRS 14.5, `docs/AI_AGENT.md` §9): added `apps/api/src/agent/regression.fixtures.json` with 30 scripted cases (10 valid, 5 impossible, 5 budget, 5 ambiguous, 5 injection) and `regression.test.ts`, which runs each through the real bounded `runAgentLoop` with `MockProvider` and a pure tool executor over the same validation/pricing engine. Cases assert tool selection/status, the fixed prompt and exactly six read-only tools, proposal/preview validity, exact price agreement with an independent calculation, clarification for ambiguous prompts, and `denied`/`INVALID_ARGUMENTS` for injection attempts.
- E2E (SRS 14.3): added `apps/api/scripts/verify-e2e.ts` + `pnpm e2e:verify` (29 checks, real Chrome/Edge against `pnpm dev`, created rows and audit entries cleaned up through Prisma in `finally`). Covers customer sign-in, option change to PKR 162,000, save design, reopen the frozen snapshot plus studio selections, quote submission, replay of the captured `Idempotency-Key` (`200`, same id/reference, one list row), admin review-queue move to Under review with a note, customer status/history, and cross-customer design/quote plus customer `/admin` boundaries.
- Documentation: added `docs/TEST_PLAN.md` mapping SRS §14.1-14.5 and every §15 P0 acceptance criterion to suites, commands and evidence; updated `AGENTS.md` scripts/facts and `docs/AI_AGENT.md` §9 + checklist.
- Gates: `pnpm test` 112/112 (`test:agent` 86/86), `pnpm typecheck`, `pnpm db:verify` 44/44, `pnpm auth:verify` 62/62, `pnpm catalogue:verify` 83/83, `pnpm configurations:verify` 48/48, `pnpm pricing:verify` 44/44, `pnpm designs:verify` 56/56, `pnpm quotes:verify` 116/116, `pnpm admin:verify` 292/292, `pnpm agent:verify` 359/359, `pnpm e2e:verify` 29/29, `pnpm agent-ui:verify` 65/65, `pnpm a11y:verify` 103/103 on rerun (one transient failure on the first attempt with no code change), `pnpm security:verify` 124/124, `pnpm security:audit`, `pnpm build`, `pnpm format:check`.

### Day 20 - 19 Dec 2026 - complete

- Pre-deployment audit fixes (commit `8de8074`, SRS FR-AUTH-01..04, NFR-SEC): public CUSTOMER-only `/register` page (`signUpInputSchema`, `apps/web/components/register-form.tsx`, `/login` link, duplicate-email and 429 copy); configurable reverse-proxy hops (`resolveTrustProxyHops` in `apps/api/src/lib/trust-proxy.ts`, `TRUST_PROXY`, `env.trustProxy`: 1 hop outside production, 2 in production for Vercel → Render; invalid values fall back; 3 unit tests); `stripSessionToken` (`apps/api/src/middleware/auth-response.ts`) removes the top-level `token` from Better Auth credential POST JSON so the HttpOnly cookie is the only browser credential; lazy workspace-membership repair in `resolveSession` (`ensureCustomerMembership` using cached `getDefaultWorkspaceId`) so `/me` cannot stay stuck at `409`; clearer API network/429 messages. P1 email verification/password reset (FR-AUTH-04) remains deferred (email delivery is a scope-freeze non-goal). Gates: `pnpm test` 118/118, `pnpm auth:verify` 69/69, `pnpm security:verify` 124/124, `pnpm e2e:verify` 35/35 (added registration flow + name-based design cleanup), `pnpm a11y:verify` 103/103, `pnpm ui:verify` 325/325, `pnpm agent-ui:verify` 65/65, `pnpm build`, `pnpm format:check`.
- Day 20 free-tier artifacts: `render.yaml` Blueprint (Node `24.12.0`, free plan, Singapore, build `corepack enable && pnpm install --frozen-lockfile --prod=false`, start `pnpm --filter @furnigrid/api start`, health `/api/v1/health`, `NODE_ENV=production`, `TRUST_PROXY=2`, generated `BETTER_AUTH_SECRET`, `sync: false` placeholders for origins/Neon/Groq, free-tier rate-limit envs); `apps/web/vercel.json` (Next.js preset, workspace-root frozen-lockfile install, `@furnigrid/web` build); `.env.example` documents `TRUST_PROXY`; `scripts/verify-deployment.mjs` + root `pnpm deploy:verify` (36 static checks for the Blueprint, Vercel config, `/api/v1/*`-only proxy, web/server secret separation and runbook; `--base-url` adds a 40-check live smoke with optional real sign-in cookie/token checks); `docs/DEPLOYMENT.md` updated (blueprint steps, exact-origin rules, build-time `API_ORIGIN`, trust-proxy hops, session-token stripping, public verification, troubleshooting, checklist); `AGENTS.md` updated.
- Local production smoke: `pnpm build`, API under `NODE_ENV=production` with `TRUST_PROXY=2`, web `next start` with the Next proxy on `:3000`; `pnpm deploy:verify -- --base-url http://localhost:3000` with the seeded demo account passed 76/76 (web CSP/HSTS and headers, `/register`, health `db: "up"`, PKR catalogue, ImgBB images, local GLB path, agent reachability, sign-in `HttpOnly; Secure; SameSite=Lax` first-party cookie, no `token` in sign-in JSON, `/me`, sign-out invalidation); `pnpm security:verify` 124/124 and `pnpm format:check` clean after the config changes.
- Public deployment (free tiers, $0): public repository pushed to GitHub (<https://github.com/mehedihasan3000/furnigrid>, `main`); Render Free web service `furnigrid-api` in Singapore (<https://furnigrid-api.onrender.com>) created with the `render.yaml` settings (Node 24.12.0, health `/api/v1/health`, `TRUST_PROXY=2`, generated `BETTER_AUTH_SECRET`, Neon pooled/direct URLs, Groq key, `WEB_ORIGIN` = `BETTER_AUTH_URL` = `https://furnigrid.vercel.app`); Vercel project `furnigrid` with Root Directory `apps/web`, Node 24.x, production deployment via CLI at <https://furnigrid.vercel.app> with only `API_ORIGIN=https://furnigrid-api.onrender.com` and `NEXT_PUBLIC_SITE_URL=https://furnigrid.vercel.app` (not Git-linked; repo push auto-deploys Render only). Neon migrations/seed in place (`pnpm db:verify` 44/44).
- Live verification: `pnpm deploy:verify -- --base-url https://furnigrid.vercel.app` 76/76 with the seeded demo account (web CSP/HSTS/headers, `/register`, proxied health `db: "up"`, PKR catalogue, ImgBB images, local GLB path, agent reachability, sign-in sets `HttpOnly; Secure; SameSite=Lax` first-party cookie, sign-in JSON omits `token`, `/me` works, sign-out invalidates the cookie); `pnpm e2e:verify -- --base-url https://furnigrid.vercel.app` 35/35 in real Chrome/Edge (registration → CUSTOMER membership → studio PKR 162,000 → design save/reopen → quote submit/replay → admin Under review → privacy boundaries, with cleanup); live guest agent turn through Vercel → Render → Groq completed in ~2.3 s with one tool call, PKR-formatted answer, `fg_agent_guest` cookie, and cascade delete (`204`). Vercel applies the web production CSP headers to proxied `/api/v1/*` responses, while the direct Render origin returns Helmet's JSON-only CSP; `deploy:verify` accepts either strict policy.
- Redeploy hardening: the first Render redeploy (triggered manually with a docs-only commit) built but failed at start with `ERR_MODULE_NOT_FOUND: packages/database/generated/client.js` because Render's cached install reported "Already up to date" and skipped the root `postinstall` (`prisma generate`), while the generated directory is git-ignored. Fix: `render.yaml` (and the live Render service build command) now runs `corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm db:generate`; `pnpm deploy:verify` asserts `pnpm db:generate` is in the build command; `docs/DEPLOYMENT.md` §4 and troubleshooting explain it. The first deploy remained live throughout and the redeploy was re-run on the fixed commit until green.
- Documentation: `docs/DEPLOYMENT.md` v1.2 records the live URLs, deployed settings and ticked §13 checklist; `docs/TEST_PLAN.md` marks the public-deployment criterion covered and adds Day 20 evidence; `AGENTS.md` updated with the live deployment facts.
