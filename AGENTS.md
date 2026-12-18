# FurniGrid

Pakistan-first furniture configurator demo: browse seeded pieces, configure a desk in 3D, get a server-priced PKR estimate, request a quote. Evaluation project - free tiers only, no payments.

pnpm workspace: `apps/web` (Next.js 16 App Router, port 3000), `apps/api` (Express 5, port 4000), `packages/contracts` (Zod schemas shared by both sides), `packages/database` (Prisma 7 schema, seed, verify script).

## Commands

- `pnpm dev` runs web + API together. `pnpm build` / `pnpm typecheck` run across the workspace.
- One app: `pnpm --filter @furnigrid/web dev` or `pnpm --filter @furnigrid/api dev`.
- Verification scripts are the integration suite; `pnpm test:agent` runs the API unit tests (Node's built-in test runner via `tsx --test`; offline `MockProvider` only):
  - `pnpm test:agent` - offline unit tests (55) for the AI provider layer (`GroqProvider`, `MockProvider`, `selectProvider`), the six tool definitions/schemas/hashing, the bounded run loop (caps, retries, timeout, cancel, failure mapping), and the agent rate limiter (per-user vs guest-IP buckets).
  - `pnpm db:verify` - read-only DB assertions (migration applied, bindings, seeded prices).
  - `pnpm auth:verify` - boots the API in-process; through the proxy: `pnpm --filter @furnigrid/api exec tsx scripts/verify-auth.ts --base-url http://localhost:3000`.
  - `pnpm catalogue:verify` - same pattern for the public catalogue + product detail.
  - `pnpm configurations:verify` - same pattern for configuration validation and the compatibility rule engine.
  - `pnpm pricing:verify` - same pattern for the pricing estimate (deterministic PKR breakdown, failure paths).
  - `pnpm designs:verify` - same pattern for saved designs (save/list/reopen, ownership, pagination).
  - `pnpm quotes:verify` - same pattern for quote requests (idempotency replay, snapshot ownership, references, history, pagination).
  - `pnpm admin:verify` - same pattern for admin catalogue/pricing management and quote review/status transitions (role gate, audit log, price rule versioning, frozen snapshots, invalid transitions, pagination, cleanup of created rows).
  - `pnpm agent:verify` - same pattern for the six read-only agent tools, workspace/ownership checks, run/tool logging, caps/timeout/cancel, concurrency `409`, provider failure, guest cookie isolation, conversation history list/filter/delete, and per-user (10) / guest-IP (20) rate-limit windows (359 assertions in-process; 195 with `--base-url`). Provider-driven turns, rate-limit windows and concurrency checks run only in-process (scripted `MockProvider`); `--base-url` checks auth, history list/detail, ownership, validation and deletion only. In-process resets agent buckets between sections; through the proxy the 5-minute buckets are shared on the running server.
  - `pnpm agent-ui:verify` - Playwright (`playwright-core` + local Chrome/Edge) browser check of the studio agent panel, requiring `pnpm dev` on port 3000 (`--base-url` optional; 65 assertions). It intercepts only `/api/v1/agent/**` with deterministic fixtures while using the real catalogue, 3D studio, and pricing API: proposal preview, explicit apply, conversation reuse, other-product preview rejection, 429/502/`LIMIT_REACHED`/503/cancel states, history list/open/continue/new/inline-delete, panel hide, mobile overflow, and no design/quote writes.
- Formatting: `pnpm format` / `pnpm format:check`. `.prettierignore` excludes `docs/`, `assets/`, `ui-ux/` and `FurniGrid_SRS.md`, so run Prettier explicitly on any doc you edit.
- On Windows, leftover dev servers are killed by port (`netstat`/`taskkill`); background `pnpm dev` does not exit on its own.

## Architecture facts that are easy to get wrong

- The browser only talks to the web origin. Next rewrites `/api/v1/:path*` to `API_ORIGIN` (default `http://localhost:4000`). No CORS, first-party cookies. Never call the API origin from client code.
- Next does not read the repo-root `.env.local`; only the API does (dotenv in `apps/api/src/env.ts`). In Vercel, set `API_ORIGIN` explicitly.
- Prisma 7: the connection URL lives in `prisma.config.ts`, the runtime needs `@prisma/adapter-pg`, and the client is generated into `packages/database/generated/` (git-ignored; never edit it, `pnpm db:generate` recreates it).
- Neon Free has no shadow database: use `pnpm db:deploy` (`migrate deploy`), never `pnpm db:migrate` against Neon.
- `pnpm db:seed` is idempotent and needs `SEED_ADMIN_PASSWORD` / `SEED_DEMO_PASSWORD`. Product images prefer the ImgBB URLs in `assets/product-images/imgbb.json`, else local SVGs (`pnpm images:render`, `pnpm images:upload`).
- Money is integer **paisa**, PKR only, always formatted with `formatPkr` from `@furnigrid/contracts`. No floats, no other currencies.
- Roles live only on `Membership.role`; a missing membership resolves to `CUSTOMER`, never admin.
- The AI provider layer lives in `apps/api/src/agent` and is server-only. `AI_PROVIDER=mock` forces `MockProvider` (never calls `fetch`); `groq` (default) uses `GROQ_API_KEY` + `GROQ_MODEL`; a missing key or any other `AI_PROVIDER` value disables the agent without affecting the rest of the API. `agent-service.ts` exposes `setAgentServiceProvider()` only for tests/verification; routes never accept model-supplied workspace or user ids. Six read-only tools live in `tool-definitions.ts` (pure) + `tools.ts` (DB/services); `run-loop.ts` enforces the 6-call/2-retry/30s limits. `agent-service.ts` also allows one active `RUNNING` run per conversation: a concurrent message gets `409 CONFLICT` before storing anything; a stale `RUNNING` row older than turn timeout + 30 s is retired as `FAILED`/`STALE_RUN`.
- Agent routes serve guests and signed-in customers. Customer conversations are owned by `userId` + workspace; guest conversations are owned by a signed `fg_agent_guest` cookie (`Path=/api/v1/agent`). Foreign or missing conversations/runs return `404`, never `403`. `GET /api/v1/agent/conversations` lists only the caller's own recent conversations (`productId?`, `limit` 1-20 default 5, minimal summaries); `DELETE /api/v1/agent/conversations/:id` is owner-only `204` with cascade delete and guest token removal. Conversation create/message routes apply `agentRateLimit()` after `optionalSession`: separate in-memory buckets from the public limiter, signed-in per-user `AGENT_RATE_LIMIT_MAX=10` and guest per-IP `AGENT_RATE_LIMIT_IP_MAX=20` per `AGENT_RATE_LIMIT_WINDOW_MS=300000`; `429 RATE_LIMITED` includes `Retry-After`. `resetRateLimits()` / `resetAgentRateLimits()` are test hooks.
- The studio agent panel (`apps/web/components/studio/agent-panel.tsx`) lives under `PriceSummary` in `ModelViewer`. It never applies a proposal while rendering: only the **Apply configuration** button calls `useStudioStore.applyProposal(selections)`, which re-prices via `POST /api/v1/pricing/estimate`. Only previews matching the current product and schema version are applicable. The panel lists the product's recent conversations in a collapsed **Earlier conversations** section; **Open** restores messages + preview/proposal and reuses the conversation id, **New conversation** clears the panel, and **Delete** confirms inline and calls `DELETE`. History failures stay local and must never disable the panel or manual configurator. Groq's free tier is 8,000 TPM, so provider JSON schemas stay compacted (Zod still enforces full constraints) and `search_products` terms match product text plus active option labels/keys; keep new tool descriptions/system-prompt text lean.
- The desk's wood tone is split across two materials (`WoodExecutiveDesk1`, `Wood1Drawer6_ExecutiveDesk1`) - finish changes must update both. Binding map: `docs/3D_ASSET_PLAN.md` §7.
- `apps/web/AGENTS.md` is generated by `next dev`; leave it alone.
- No git repository is initialized here and there is no root README yet (planned for Day 21).
