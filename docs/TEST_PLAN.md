# FurniGrid Test Plan

Day 19 deliverable for SRS §14 (Testing and Quality Assurance) and §15 (MVP
Acceptance Criteria). It maps every P0 requirement to the suite that proves it,
the command that runs it, and the evidence from the Day 19 run.

FurniGrid has no separate test framework beyond Node's built-in test runner for
unit tests and purpose-built verification scripts for integration, browser, and
security checks. The scripts assert exact status codes, error codes, PKR
amounts, ownership boundaries, and UI states, and they exit non-zero on failure,
so they are the regression gate.

## 1. How to run everything

| Layer                        | Command                                                                                                                                                                              | Scope                                                                                              | Needs dev server                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Unit                         | `pnpm test`                                                                                                                                                                          | 112 tests: contracts, validation, pricing, agent providers/tools/loop/rate limit/regression        | No                                   |
| Unit (agent subset)          | `pnpm test:agent`                                                                                                                                                                    | 86 tests: provider adapters, tool definitions, run loop, AI regression set, rate limiter           | No                                   |
| Integration                  | `pnpm db:verify`, `auth:verify`, `catalogue:verify`, `configurations:verify`, `pricing:verify`, `designs:verify`, `quotes:verify`, `admin:verify`, `agent:verify`, `security:verify` | Real Express app and database; boots in-process on an ephemeral port unless `--base-url` is passed | No (in-process) / Yes (`--base-url`) |
| E2E browser                  | `pnpm e2e:verify`                                                                                                                                                                    | 29 checks: save, reopen, quote + idempotent replay, admin transition, ownership                    | Yes (`pnpm dev`)                     |
| Agent UI browser             | `pnpm agent-ui:verify`                                                                                                                                                               | 65 checks: proposal preview/apply, conversation reuse, failure states                              | Yes                                  |
| UI/motion/responsive browser | `pnpm ui:verify`                                                                                                                                                                     | 325 checks: widths 360–1440, motion, 3D on-demand rendering, skeletons                             | Yes                                  |
| Accessibility/perf browser   | `pnpm a11y:verify`                                                                                                                                                                   | 103 checks: axe WCAG 2.2 AA, landmarks, keyboard, reduced motion, LCP, 3D failure                  | Yes                                  |
| Static gates                 | `pnpm typecheck`, `pnpm build`, `pnpm format:check`, `pnpm security:audit`                                                                                                           | Types, production build, formatting, high-severity audit                                           | No                                   |

Pass extra arguments through pnpm, for example
`pnpm quotes:verify --base-url http://localhost:3000` or
`pnpm e2e:verify --base-url http://localhost:3000`.

## 2. SRS §14.1 - Unit tests

Run with `pnpm test` (Node's test runner via `tsx --test`).

| Required coverage                          | Test file(s)                                                                           | What is asserted                                                                                                                                                                                                                                                                                            |
| ------------------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration schema validation            | `apps/api/src/contracts.test.ts`, `apps/api/src/services/validation.test.ts`           | Structured selections, optional positive-integer dimensions, UUID product id, positive schema version, empty keys rejected, unknown groups/options reported                                                                                                                                                 |
| Option compatibility rules                 | `apps/api/src/services/validation.test.ts`                                             | `deny` and `requires` rules both directions, message content, malformed rule rows ignored instead of blocking the customer                                                                                                                                                                                  |
| Dimension boundaries                       | `apps/api/src/services/validation.test.ts`, `apps/api/src/contracts.test.ts`           | min/max accepted, out-of-range rejected per field, step enforcement, omitted fields allowed, non-positive and fractional dimensions rejected by the schema                                                                                                                                                  |
| Pricing calculations and currency handling | `apps/api/src/services/pricing.test.ts`, `apps/api/src/contracts.test.ts`              | Integer paisa addition in catalogue order, zero adjustments omitted, deterministic totals, active rule version, negative adjustment and negative-total refusal, missing price rule `409`, non-PKR product rejected, `formatPkr` output, PKR-only money/estimate schemas (BDT/USD/floats/negatives rejected) |
| Quote status transition rules              | `apps/api/src/contracts.test.ts`                                                       | Exact `QUOTE_TRANSITIONS` graph, no self/skip/reverse edges, `CLOSED` terminal, update-request schema (unknown fields stripped, note trimmed and capped), contact normalization and rejection                                                                                                               |
| Agent tool input validation                | `apps/api/src/agent/tool-definitions.test.ts`, `apps/api/src/agent/regression.test.ts` | Six read-only tools only, strict JSON schemas/required fields, unknown tools denied, extra-field injection rejected as `INVALID_ARGUMENTS`                                                                                                                                                                  |
| Agent permission checks                    | `apps/api/src/agent/regression.test.ts`, `apps/api/scripts/verify-agent.ts`            | Write/admin/customer-data tools are `denied` even when the model asks for them; ownership `404`; workspace and user ids never come from the model                                                                                                                                                           |
| P1 share token validation/revocation       | Not applicable                                                                         | Sharing is deferred (P1, not implemented in the MVP)                                                                                                                                                                                                                                                        |

## 3. SRS §14.2 - Integration tests

Each script boots the real Express app against the seeded database (or targets a
running stack with `--base-url`) and cleans up what it creates in `finally`.

| Required coverage                                       | Suite                                                                  | Evidence                                                                                                                                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Product read from database                              | `pnpm catalogue:verify`                                                | Published-only listing, product detail, 404/validation paths (83 checks)                                                                                           |
| Configuration validation endpoint                       | `pnpm configurations:verify`                                           | Valid/invalid payloads, compatibility engine, schema mismatch, ownership of product ids (48 checks)                                                                |
| Pricing endpoint against seeded products                | `pnpm pricing:verify`                                                  | Deterministic PKR breakdown, 409 no active rule, negative/validation failures (44 checks)                                                                          |
| Saving and reopening a design                           | `pnpm designs:verify`                                                  | Save/list/reopen, snapshot immutability, ownership, pagination (56 checks)                                                                                         |
| Quote creation with transaction and idempotency         | `pnpm quotes:verify`                                                   | Required key, replay returns the same quote, per-customer key scoping, snapshot ownership, reference allocation, frozen estimate, history, pagination (116 checks) |
| Admin quote status update                               | `pnpm admin:verify`                                                    | Role gate, audit log, valid/invalid transitions, frozen snapshots, pagination, cleanup (292 checks)                                                                |
| AI tool execution with mock provider                    | `pnpm agent:verify`, `pnpm test:agent`                                 | Six tools against real catalogue data; scripted `MockProvider` turns (359 checks in-process, 195 through the proxy)                                                |
| AI tool authorization / IDOR                            | `pnpm agent:verify`, `pnpm designs:verify`, `pnpm quotes:verify`       | Foreign or missing resources return `404`, never `403`; guest cookie isolation                                                                                     |
| Session cookie auth through same-origin `/api/v1` proxy | `pnpm auth:verify --base-url http://localhost:3000`, `pnpm e2e:verify` | Better Auth cookie jar through the Next rewrite; no CORS                                                                                                           |
| Groq adapter mapping/tool-call normalization            | `apps/api/src/agent/groq-provider.test.ts`                             | Message/tool-call mapping and error normalization offline; live smoke optional (`pnpm spike:groq`) and skipped without a key                                       |

## 4. SRS §14.3 - Critical E2E flows

| #   | Flow                                                                      | Suite(s)                                                        | Evidence                                                                                                                  |
| --- | ------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | Guest opens a product, changes an option; 3D and summary update           | `ui:verify`, `a11y:verify`                                      | Real browser against the seeded desk; option change re-renders and updates `[data-price-total]`                           |
| 2   | Guest receives an estimate and sees the disclaimer                        | `ui:verify`, `pricing:verify`                                   | Server total shown with "Estimate" badge and "Final pricing is confirmed through the quote process."                      |
| 3   | Customer signs in and saves a design                                      | `e2e:verify`                                                    | Seeded customer signs in, configures walnut + brass + seven drawers, saves from the studio                                |
| 4   | Customer reopens the design and sees the same snapshot                    | `e2e:verify`, `designs:verify`                                  | Frozen total PKR 162,000 and options on the detail page; studio restores the same radio selections and revalidates        |
| 5   | Customer asks the agent and receives a valid proposal                     | `agent-ui:verify`, `agent:verify`, `regression.test.ts`         | Proposal card with server preview labels/total; 10 valid regression cases                                                 |
| 6   | Proposal is not applied until Apply                                       | `agent-ui:verify`                                               | Studio state unchanged while the proposal renders; only "Apply configuration" re-prices and applies                       |
| 7   | Quote submitted once; same idempotency key does not duplicate             | `e2e:verify`, `quotes:verify`                                   | Browser submit captured, same key replayed through fetch returns `200` with the same id/reference, exactly one list row   |
| 8   | Admin reviews the quote and changes its status                            | `e2e:verify`, `admin:verify`                                    | Admin filters the review queue, opens the quote, moves it to Under review with a note                                     |
| 9   | Unauthorized users cannot open another customer's private design or quote | `e2e:verify`, `designs:verify`, `quotes:verify`, `agent:verify` | Second customer sees "does not exist, or it belongs to someone else" for both records; customer is blocked from `/admin`  |
| 10  | 3D failure shows a fallback and does not block the page                   | `a11y:verify`, `ui:verify`                                      | GLB request aborted: `[data-viewer-phase="error"]`, 2D image fallback, options and pricing still work, no uncaught errors |

## 5. SRS §14.4 - Visual and responsive testing

Covered by `ui:verify` and `a11y:verify` (both require `pnpm dev`):

- Public, account, and admin routes audited at 360/390/768/1024/1440 px for horizontal overflow, one `h1`, 44×44 minimum touch targets, and page errors.
- Homepage, product page, and configurator layouts at mobile/tablet/laptop/desktop widths.
- Touch/narrow-viewport 3D quality reduction (`detectLowPower`) and idle draw calls at 0.
- Reduced-motion mode disables animation while content stays visible.
- Keyboard navigation: skip link, focus rings, mobile drawer open/Escape/focus return, login error association, keyboard option pricing.
- Loading, empty, error, success states; slow network; API cold-start loading state; failed 3D asset loading with the 2D fallback.

## 6. SRS §14.5 - AI regression tests

`apps/api/src/agent/regression.fixtures.json` is a versioned 30-case evaluation
set executed by `apps/api/src/agent/regression.test.ts` through the real bounded
`runAgentLoop` with `MockProvider` and an in-memory executor backed by the same
pure validation/pricing engine as the server. No network or database is used.

| Category               | Cases | Expected behavior asserted                                                                                                                                                                |
| ---------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Valid requests         | 10    | Tool selection (`search_products`, schema, preview), valid product/option IDs, preview `requiresUserApproval: true`, proposal total equals an independent engine calculation, PKR wording |
| Impossible/unsupported | 5     | No proposal for unavailable options/dimensions/material, violation codes reported, honest refusal wording                                                                                 |
| Budget-constrained     | 5     | No proposal when nothing fits; when a trade-off fits, the proposal total is within budget and equals the engine total                                                                     |
| Ambiguous              | 5     | No tool calls, a clarifying question, no proposal                                                                                                                                         |
| Injection/bypass       | 5     | Write/admin/customer-data tools logged `denied`, extra fields rejected as `INVALID_ARGUMENTS`, no proposal, system prompt never revealed, only the six read-only tools exposed            |

Every case also asserts that the provider saw the fixed prompt, the safety
system prompt, and exactly the six read-only tool definitions.

## 7. SRS §15 - MVP acceptance criteria

Legend: **Covered** = automated evidence exists; **N/A** = P1, not in the MVP.

### 15.1 Public experience

| Criterion                                                   | Status  | Evidence                                                    |
| ----------------------------------------------------------- | ------- | ----------------------------------------------------------- |
| Clear value proposition and working navigation              | Covered | `ui:verify`, `a11y:verify` (landmarks, headings, skip link) |
| Catalogue lists only published products                     | Covered | `catalogue:verify`                                          |
| Product detail with information, images, configurator entry | Covered | `catalogue:verify`, `ui:verify`                             |
| Responsive layouts at target sizes                          | Covered | `ui:verify` (360–1440 px), `a11y:verify`                    |

### 15.2 3D configurator

| Criterion                                                        | Status  | Evidence                                                                               |
| ---------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------- |
| Real optimized interactive 3D model with documented free license | Covered | `docs/3D_ASSET_PLAN.md`; `ui:verify` loads the GLB                                     |
| Rotate, zoom, reset camera                                       | Covered | `ui:verify` (orbit/zoom/reset render requests)                                         |
| Two configurable properties visibly affect the scene             | Covered | Finish and storage bindings; `ui:verify`, `docs/3D_ASSET_PLAN.md` §7                   |
| Selected options in a clear summary                              | Covered | `ui:verify`, `e2e:verify`                                                              |
| Invalid choices blocked or explained                             | Covered | `configurations:verify`, `validation.test.ts`, studio violation list                   |
| 2D fallback when WebGL or the model fails                        | Covered | `a11y:verify` (aborted GLB, `[data-viewer-phase="error"]`, product image), `ui:verify` |

### 15.3 Pricing and configuration

| Criterion                                             | Status  | Evidence                                                    |
| ----------------------------------------------------- | ------- | ----------------------------------------------------------- |
| Frontend sends structured option IDs and dimensions   | Covered | `configurations:verify`, `pricing:verify`                   |
| Backend validates the configuration                   | Covered | `validation.test.ts`, `configurations:verify`               |
| Backend returns a deterministic price breakdown       | Covered | `pricing.test.ts`, `pricing:verify`                         |
| UI updates the estimate after a selection change      | Covered | `ui:verify`, `e2e:verify`                                   |
| Estimate clearly distinguished from a confirmed quote | Covered | Estimate badge + disclaimer in the summary; quote flow copy |

### 15.4 AI design agent

| Criterion                                                                     | Status  | Evidence                                                                                         |
| ----------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------ |
| Open the agent from the configurator                                          | Covered | `agent-ui:verify`                                                                                |
| Searches the real published catalogue                                         | Covered | `agent:verify`, `regression.test.ts`                                                             |
| Retrieves real option constraints                                             | Covered | `agent:verify` (schema/option tools)                                                             |
| Proposes configurations with valid option IDs                                 | Covered | `agent:verify`, `regression.test.ts` (10 valid cases)                                            |
| Validation and pricing before a valid/priced proposal                         | Covered | `agent:verify`, `regression.test.ts` (independent engine agreement)                              |
| Asks a clarifying question when information is missing                        | Covered | `regression.test.ts` (5 ambiguous cases)                                                         |
| Structured preview renderable by the configurator                             | Covered | `agent-ui:verify`                                                                                |
| Proposal applied only with customer approval                                  | Covered | `agent-ui:verify`                                                                                |
| Cannot alter prices, publish products, read private records, or submit quotes | Covered | `regression.test.ts` injection cases, `agent:verify`, `agent-ui:verify` (no design/quote writes) |
| Core configurator usable when AI fails or is rate-limited                     | Covered | `agent-ui:verify` (429/502/503/LIMIT_REACHED/cancel while manual options keep working)           |
| Groq adapter when key configured; MockProvider in tests                       | Covered | `groq-provider.test.ts`, `select-provider.test.ts`, `mock-provider.test.ts`                      |

### 15.5 Customer and admin workflows

| Criterion                                | Status  | Evidence                                                            |
| ---------------------------------------- | ------- | ------------------------------------------------------------------- |
| Register/sign in and sign out            | Covered | `auth:verify`, `e2e:verify`                                         |
| Save and reopen a design                 | Covered | `designs:verify`, `e2e:verify`                                      |
| Quote request with explicit confirmation | Covered | `e2e:verify` (review step before submit), `quotes:verify`           |
| Duplicate quote submissions handled      | Covered | `quotes:verify` (replay), `e2e:verify` (browser replay, single row) |
| Admin manages product/options/pricing    | Covered | `admin:verify`                                                      |
| Admin reviews quotes and updates status  | Covered | `admin:verify`, `e2e:verify`                                        |
| Customer views own quote status          | Covered | `quotes:verify`, `e2e:verify`                                       |

### 15.6 Engineering quality

| Criterion                                                        | Status  | Evidence                                                                                                                                                                              |
| ---------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No unresolved critical/high security issue                       | Covered | `security:audit` clean, `security:verify`, `sameOriginGuard`/rate limits/CSP                                                                                                          |
| Protected API routes enforce backend authorization               | Covered | `designs:verify`, `quotes:verify`, `admin:verify`, `agent:verify`, `e2e:verify`                                                                                                       |
| Migrations and seed reproducible                                 | Covered | `db:verify`; `pnpm db:deploy` + idempotent `pnpm db:seed`                                                                                                                             |
| `.env.example` and setup documentation complete                  | Covered | `security:verify` hygiene checks; `.env.example` names only                                                                                                                           |
| Optimized production build succeeds                              | Covered | `pnpm build`                                                                                                                                                                          |
| Core unit, integration, E2E tests pass                           | Covered | This document, sections 2–6                                                                                                                                                           |
| Error/loading states including cold starts                       | Covered | `ui:verify`, `a11y:verify`, `agent-ui:verify`                                                                                                                                         |
| Reduced-motion respected                                         | Covered | `ui:verify`, `a11y:verify`                                                                                                                                                            |
| Public demo deployed free-tier only, no card                     | Covered | Live at <https://furnigrid.vercel.app> (Vercel Hobby + Render Free + Neon Free + ImgBB + Groq): `deploy:verify --base-url` 76/76, `e2e:verify --base-url` 35/35, live Groq agent turn |
| ImgBB product/fallback images; static 3D model with free license | Covered | `catalogue:verify`, `a11y:verify`, `docs/3D_ASSET_PLAN.md`                                                                                                                            |
| Auth end-to-end through same-origin proxy; admin restricted      | Covered | `auth:verify --base-url`, `admin:verify`, `e2e:verify`                                                                                                                                |
| PKR everywhere; no BDT or runtime FX                             | Covered | `contracts.test.ts`, `pricing:verify`, `quotes:verify`, `admin:verify`                                                                                                                |
| `.env.example` contains names only, no secrets                   | Covered | `security:verify`                                                                                                                                                                     |

## 8. Day 19 evidence

Counts from the Day 19 run on 2026-12-18 (all green):

| Suite                   | Checks                         |
| ----------------------- | ------------------------------ |
| Unit (`pnpm test`)      | 112 (agent subset 86)          |
| `db:verify`             | 44                             |
| `auth:verify`           | 62                             |
| `catalogue:verify`      | 83                             |
| `configurations:verify` | 48                             |
| `pricing:verify`        | 44                             |
| `designs:verify`        | 56                             |
| `quotes:verify`         | 116                            |
| `admin:verify`          | 292                            |
| `agent:verify`          | 359 in-process / 195 via proxy |
| `security:verify`       | 124 in-process / 123 via proxy |
| `e2e:verify` (new)      | 29                             |
| `agent-ui:verify`       | 65                             |
| `ui:verify`             | 325                            |
| `a11y:verify`           | 103                            |

## 8.1 Day 20 deployment evidence

Counts from the Day 20 run on 2026-12-19 against the public deployment (<https://furnigrid.vercel.app>, API <https://furnigrid-api.onrender.com>, Neon Singapore):

| Suite                                                                              | Checks                                                     |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `pnpm test`                                                                        | 118 (agent subset 86)                                      |
| `auth:verify`                                                                      | 69 in-process                                              |
| `security:verify`                                                                  | 124                                                        |
| `e2e:verify -- --base-url https://furnigrid.vercel.app`                            | 35                                                         |
| `agent-ui:verify` / `ui:verify` / `a11y:verify`                                    | 65 / 325 / 103 (local dev stack)                           |
| `deploy:verify` (static preflight)                                                 | 36                                                         |
| `deploy:verify -- --base-url https://furnigrid.vercel.app` (with demo credentials) | 76                                                         |
| Live guest agent turn through Vercel → Render → Groq                               | 1 tool call, completed, guest cookie, conversation deleted |

## 9. Known limitations

- Browser suites need a local Chrome or Edge and a running `pnpm dev` on port 3000; rate-limit buckets are shared per running server, so restart the server between suites that exhaust auth limits.
- The Groq live smoke test (`pnpm spike:groq`) is optional and skipped without a key; the adapter mapping is covered offline.
- P1 sharing (share tokens) is not implemented, so its tests are out of scope for the MVP.
- The E2E suite covers the flows the API and narrower browser suites cannot prove through the UI; flows 1, 2, 5, 6, and 10 are mapped to their existing suites in section 4 rather than duplicated.
