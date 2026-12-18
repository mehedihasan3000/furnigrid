/**
 * Day 18 security, privacy, and warm-performance verification (SRS A§11.1,
 * A§12.1, Deployment A§11).
 *
 * Run: pnpm security:verify
 * Through the built web proxy: pnpm security:verify --base-url http://localhost:3000
 *
 * Boots the real Express app on an ephemeral port unless `--base-url` is
 * supplied. Checks:
 * - API security headers (strict CSP, nosniff, frame denial, referrer policy,
 *   HSTS, no x-powered-by, no CORS wildcard),
 * - error envelope without stack traces or internal paths,
 * - same-origin CSRF guard on public, cookie-authenticated, and agent routes;
 *   foreign/null origins and cookie mutations without Origin are refused,
 * - auth rate limiting on sign-in/sign-up (429 + headers) and its reset hook,
 * - HttpOnly/SameSite cookies and hashed passwords,
 * - ImgBB/fallback image URL allowlist and static model URL shape,
 * - `.env.example`/tracked-file hygiene and no secret values in the client
 *   bundle (`.next/static`, built beforehand),
 * - warm API p95 latency targets (catalogue/config ≤ 500 ms, pricing ≤ 300 ms).
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { productImageUrlSchema, type ProductDetail } from "@furnigrid/contracts";
import { disconnectPrisma, getPrisma } from "@furnigrid/database";

import { createApp } from "../src/app.js";
import { env } from "../src/env.js";
import { resetAuthRateLimits, resetRateLimits } from "../src/middleware/rate-limit.js";

type Row = Record<string, unknown>;

const failures: string[] = [];
let passes = 0;

function pass(label: string) {
  passes += 1;
  console.log(`  ok   ${label}`);
}

function fail(label: string, detail: string) {
  failures.push(`${label} - ${detail}`);
  console.log(`  FAIL ${label} - ${detail}`);
}

function check(label: string, condition: boolean, detail = "condition is false") {
  if (condition) pass(label);
  else fail(label, detail);
}

function equals<T>(label: string, actual: T, expected: T) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) pass(label);
  else fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function section(title: string) {
  console.log(`\n${title}`);
}

type Reply = {
  status: number;
  body: Row | null;
  rawBody: string;
  headers: Headers;
  setCookie: string[];
};

type RequestOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  ip?: string;
};

async function request(
  baseUrl: string,
  path: string,
  options: RequestOptions = {},
): Promise<Reply> {
  const headers = new Headers({
    accept: "application/json",
    "user-agent": "FurniGrid-SecurityVerify/1.0",
    ...(options.ip ? { "x-forwarded-for": options.ip } : {}),
  });
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    headers.set(name, value);
  }
  let body: string | undefined;
  if (options.body !== undefined) {
    if (typeof options.body === "string") body = options.body;
    else {
      body = JSON.stringify(options.body);
      if (!headers.has("content-type")) headers.set("content-type", "application/json");
    }
  }
  const response = await fetch(new URL(path, baseUrl), {
    method: options.method ?? (body !== undefined ? "POST" : "GET"),
    headers,
    body,
    redirect: "manual",
  });
  const rawBody = await response.text();
  let parsed: Row | null = null;
  if (rawBody) {
    try {
      parsed = JSON.parse(rawBody) as Row;
    } catch {
      parsed = null;
    }
  }
  return {
    status: response.status,
    body: parsed,
    rawBody,
    headers: response.headers,
    setCookie: response.headers.getSetCookie(),
  };
}

function errorCode(reply: Reply): unknown {
  return (reply.body?.error as Row | undefined)?.code;
}

function p95(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.max(Math.ceil(sorted.length * 0.95) - 1, 0)] ?? 0;
}

function filesUnder(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) files.push(...filesUnder(full));
    else files.push(full);
  }
  return files;
}

async function main() {
  const baseUrlArgIndex = process.argv.indexOf("--base-url");
  const externalBaseUrl = baseUrlArgIndex >= 0 ? process.argv[baseUrlArgIndex + 1] : undefined;

  let server: ReturnType<typeof createServer> | undefined;
  let baseUrl: string;
  const inProcess = !externalBaseUrl;

  if (externalBaseUrl) {
    baseUrl = externalBaseUrl;
    console.log(`Verifying against ${baseUrl}`);
  } else {
    const localServer = createServer(createApp());
    await new Promise<void>((resolve) => localServer.listen(0, "127.0.0.1", resolve));
    server = localServer;
    const { port } = localServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
    console.log(`Verifying against the in-process API on ${baseUrl}`);
  }

  const prisma = getPrisma();
  const allowedOrigin = env.webOrigin;

  try {
    // ---------------------------------------------------------------------
    section("API security headers");
    const catalogue = await request(baseUrl, "/api/v1/products", {
      headers: { origin: "http://evil.example" },
    });
    equals("catalogue read succeeds", catalogue.status, 200);
    equals(
      "x-content-type-options is nosniff",
      catalogue.headers.get("x-content-type-options"),
      "nosniff",
    );
    equals("x-frame-options is DENY", catalogue.headers.get("x-frame-options"), "DENY");
    equals(
      "referrer-policy is no-referrer",
      catalogue.headers.get("referrer-policy"),
      "no-referrer",
    );
    equals(
      "cross-origin-resource-policy is same-origin",
      catalogue.headers.get("cross-origin-resource-policy"),
      "same-origin",
    );
    check("x-powered-by is not exposed", catalogue.headers.get("x-powered-by") === null);
    check(
      "strict-transport-security is set",
      (catalogue.headers.get("strict-transport-security") ?? "").includes("max-age="),
    );
    const apiCsp = catalogue.headers.get("content-security-policy") ?? "";
    check("API CSP defaults to none", apiCsp.includes("default-src 'none'"), apiCsp);
    check("API CSP denies framing", apiCsp.includes("frame-ancestors 'none'"), apiCsp);
    check("API CSP denies form posts", apiCsp.includes("form-action 'none'"), apiCsp);
    check(
      "API CSP does not allow inline or eval scripts",
      !apiCsp.includes("unsafe-inline") && !apiCsp.includes("unsafe-eval"),
      apiCsp,
    );
    check(
      "no CORS header is emitted for a foreign Origin",
      catalogue.headers.get("access-control-allow-origin") === null,
    );
    check("request id header is present", Boolean(catalogue.headers.get("x-request-id")));
    const notFound = await request(baseUrl, "/api/v1/does-not-exist");
    equals("unknown API route is 404", notFound.status, 404);
    equals("404 uses the error envelope", errorCode(notFound), "NOT_FOUND");
    check(
      "404 body carries requestId",
      typeof (notFound.body?.error as Row | undefined)?.requestId === "string",
    );

    section("Error responses never leak internals");
    const malformed = await request(baseUrl, "/api/v1/configurations/validate", {
      body: "{not json",
      headers: { "content-type": "application/json", origin: allowedOrigin },
    });
    equals("malformed JSON is 400", malformed.status, 400);
    equals("malformed JSON code", errorCode(malformed), "VALIDATION_ERROR");
    const malformedText = malformed.rawBody.toLowerCase();
    check(
      "malformed JSON response has no stack trace or source path",
      !malformedText.includes("syntaxerror") &&
        !malformedText.includes("at json") &&
        !malformedText.includes("node_modules") &&
        !malformedText.includes("apps\\") &&
        !malformedText.includes("apps/"),
    );
    const badQuery = await request(baseUrl, "/api/v1/products?limit=999");
    equals("invalid query is 400", badQuery.status, 400);
    equals("invalid query code", errorCode(badQuery), "VALIDATION_ERROR");
    check(
      "invalid query response leaks no stack",
      !badQuery.rawBody.toLowerCase().includes("stack"),
    );

    // ---------------------------------------------------------------------
    section("Same-origin CSRF guard");
    const deskId = "44444444-4444-4444-8444-444444444444";
    const detailForCsrf = await request(baseUrl, "/api/v1/products/executive-desk");
    equals("desk detail available for CSRF tests", detailForCsrf.status, 200);
    const desk = detailForCsrf.body as unknown as ProductDetail;
    const defaults: Record<string, string> = {};
    for (const group of desk.optionGroups) {
      const first = group.options[0];
      if (first) defaults[group.key] = first.key;
    }
    const pricingPayload = {
      productId: desk.id,
      schemaVersion: desk.schemaVersion,
      configuration: { selections: defaults },
    };

    const foreignEstimate = await request(baseUrl, "/api/v1/pricing/estimate", {
      body: pricingPayload,
      headers: { origin: "http://evil.example" },
    });
    equals("foreign-origin pricing POST is 403", foreignEstimate.status, 403);
    equals("foreign-origin error code", errorCode(foreignEstimate), "FORBIDDEN");
    const foreignValidate = await request(baseUrl, "/api/v1/configurations/validate", {
      body: pricingPayload,
      headers: { origin: "http://evil.example" },
    });
    equals("foreign-origin validate POST is 403", foreignValidate.status, 403);
    const allowedEstimate = await request(baseUrl, "/api/v1/pricing/estimate", {
      body: pricingPayload,
      headers: { origin: allowedOrigin },
    });
    equals("trusted-origin pricing POST succeeds", allowedEstimate.status, 200);

    const nullOrigin = await request(baseUrl, "/api/v1/configurations/validate", {
      body: pricingPayload,
      headers: { origin: "null" },
    });
    equals("null Origin is rejected", nullOrigin.status, 403);
    const crossSite = await request(baseUrl, "/api/v1/configurations/validate", {
      body: pricingPayload,
      headers: { "sec-fetch-site": "cross-site" },
    });
    equals("Sec-Fetch-Site cross-site is rejected", crossSite.status, 403);
    const badReferer = await request(baseUrl, "/api/v1/configurations/validate", {
      body: pricingPayload,
      headers: { referer: "http://evil.example/form" },
    });
    equals("foreign Referer is rejected", badReferer.status, 403);

    const foreignDesign = await request(baseUrl, "/api/v1/me/designs", {
      body: {},
      headers: { origin: "http://evil.example", cookie: "better-auth.session_token=bogus" },
    });
    equals("foreign-origin cookie route is 403 before auth", foreignDesign.status, 403);
    const cookieNoOrigin = await request(baseUrl, "/api/v1/me/designs", {
      body: {},
      headers: { cookie: "better-auth.session_token=bogus" },
    });
    equals("cookie mutation without Origin is refused", cookieNoOrigin.status, 403);
    equals("cookie mutation error code", errorCode(cookieNoOrigin), "FORBIDDEN");
    const designWithOrigin = await request(baseUrl, "/api/v1/me/designs", {
      body: {},
      headers: { origin: allowedOrigin, cookie: "better-auth.session_token=bogus" },
    });
    equals("trusted-origin cookie route reaches session auth", designWithOrigin.status, 401);
    const foreignQuote = await request(baseUrl, "/api/v1/quotes", {
      body: {},
      headers: { origin: "http://evil.example", cookie: "better-auth.session_token=bogus" },
    });
    equals("foreign-origin quote POST is 403", foreignQuote.status, 403);
    const foreignAgent = await request(baseUrl, "/api/v1/agent/conversations", {
      body: { productId: deskId },
      headers: { origin: "http://evil.example" },
    });
    equals("foreign-origin agent POST is 403", foreignAgent.status, 403);
    check(
      "foreign-origin agent POST issues no guest cookie",
      !foreignAgent.setCookie.some((cookie) => cookie.includes("fg_agent_guest=")),
    );
    const foreignSignIn = await request(baseUrl, "/api/v1/auth/sign-in/email", {
      body: { email: demoEmail(), password: "not-the-password" },
      headers: { origin: "http://evil.example", "x-forwarded-for": "198.51.100.10" },
    });
    check(
      "foreign-origin sign-in is refused",
      foreignSignIn.status === 403 || foreignSignIn.status === 401,
      `status ${foreignSignIn.status}`,
    );
    check("foreign-origin sign-in issues no cookie", foreignSignIn.setCookie.length === 0);

    // ---------------------------------------------------------------------
    section("Auth rate limiting");
    if (inProcess) resetAuthRateLimits();
    const authIp = "198.51.100.77";
    const signUpBody = {
      email: `security-verify-${Date.now()}@furnigrid.test`,
      password: "Security-Verify-Password-1",
      name: "Security Verify",
    };
    let firstLimited: Reply | null = null;
    let limitedAt = 0;
    const max = env.authRateLimitMax;
    for (let attempt = 1; attempt <= max + 1; attempt += 1) {
      const reply = await request(baseUrl, "/api/v1/auth/sign-in/email", {
        body: { email: "demo@furnigrid.pk", password: "wrong-password" },
        headers: { origin: allowedOrigin, "x-forwarded-for": authIp },
      });
      if (reply.status === 429) {
        firstLimited = reply;
        limitedAt = attempt;
        break;
      }
      check(
        `attempt ${attempt} is handled by Better Auth`,
        reply.status === 401 || reply.status === 400,
        `status ${reply.status}`,
      );
    }
    if (firstLimited) {
      equals(`sign-in is limited after ${max} attempts`, limitedAt, max + 1);
      equals("limited sign-in code", errorCode(firstLimited), "RATE_LIMITED");
      check("Retry-After header is set", Boolean(firstLimited.headers.get("retry-after")));
      equals("RateLimit-Limit header", firstLimited.headers.get("ratelimit-limit"), String(max));
      equals("RateLimit-Remaining header", firstLimited.headers.get("ratelimit-remaining"), "0");
      check("RateLimit-Reset header is set", Boolean(firstLimited.headers.get("ratelimit-reset")));
      const limitedSignUp = await request(baseUrl, "/api/v1/auth/sign-up/email", {
        body: signUpBody,
        headers: { origin: allowedOrigin, "x-forwarded-for": authIp },
      });
      equals("sign-up shares the credential window", limitedSignUp.status, 429);
      const otherIp = await request(baseUrl, "/api/v1/auth/sign-in/email", {
        body: { email: "demo@furnigrid.pk", password: "wrong-password" },
        headers: { origin: allowedOrigin, "x-forwarded-for": "198.51.100.78" },
      });
      equals("another IP is unaffected", otherIp.status, 401);
      const sessionReadWhileLimited = await request(baseUrl, "/api/v1/auth/get-session", {
        headers: { "x-forwarded-for": authIp },
      });
      equals("non-credential auth reads are not limited", sessionReadWhileLimited.status, 200);
    } else {
      fail("auth rate limit", `expected a 429 within ${max + 1} attempts but none arrived`);
    }
    if (inProcess) {
      resetAuthRateLimits();
      const afterReset = await request(baseUrl, "/api/v1/auth/sign-in/email", {
        body: { email: "demo@furnigrid.pk", password: "wrong-password" },
        headers: { origin: allowedOrigin, "x-forwarded-for": authIp },
      });
      equals("resetAuthRateLimits clears the window", afterReset.status, 401);
    }

    // ---------------------------------------------------------------------
    section("Cookies, password hashing, and admin provisioning");
    const demoPassword = process.env.SEED_DEMO_PASSWORD;
    const demo = await prisma.user.findUnique({ where: { email: "demo@furnigrid.pk" } });
    check("seeded demo user exists", demo !== null);
    if (demo) {
      const account = await prisma.account.findFirst({
        where: { userId: demo.id, providerId: "credential" },
        select: { password: true },
      });
      const stored = account?.password ?? "";
      check("stored password is present", stored.length > 0);
      check(
        "stored password is a hash, not plaintext",
        stored.length >= 40 && (!demoPassword || stored !== demoPassword),
        `length ${stored.length}`,
      );
      check(
        "stored hash does not contain the plaintext password",
        !demoPassword || !stored.includes(demoPassword),
      );
      const adminMembership = await prisma.membership.findFirst({
        where: { user: { email: "admin@furnigrid.pk" } },
        select: { role: true },
      });
      equals("only the seeded admin has the ADMIN membership", adminMembership?.role, "ADMIN");
    }
    if (demoPassword) {
      const signInIp = "198.51.100.88";
      const signIn = await request(baseUrl, "/api/v1/auth/sign-in/email", {
        body: { email: "demo@furnigrid.pk", password: demoPassword },
        headers: { origin: allowedOrigin, "x-forwarded-for": signInIp },
      });
      equals("seeded customer sign-in succeeds", signIn.status, 200);
      const sessionCookie = signIn.setCookie.find((cookie) => cookie.includes("session_token"));
      check("session cookie is issued", Boolean(sessionCookie));
      if (sessionCookie) {
        check("session cookie is HttpOnly", /;\s*HttpOnly/i.test(sessionCookie), sessionCookie);
        check(
          "session cookie is SameSite=Lax",
          /;\s*SameSite=Lax/i.test(sessionCookie),
          sessionCookie,
        );
        check("session cookie path is /", /;\s*Path=\/(?:;|$)/i.test(sessionCookie), sessionCookie);
        if (env.isProduction) {
          check("session cookie is Secure in production", /;\s*Secure/i.test(sessionCookie));
        }
        const cookiePair = sessionCookie.split(";")[0] ?? "";
        const me = await request(baseUrl, "/api/v1/me", {
          headers: { cookie: cookiePair, "x-forwarded-for": signInIp },
        });
        equals("session cookie authenticates /me", me.status, 200);
        const signOut = await request(baseUrl, "/api/v1/auth/sign-out", {
          method: "POST",
          headers: { origin: allowedOrigin, cookie: cookiePair, "x-forwarded-for": signInIp },
        });
        equals("sign-out succeeds", signOut.status, 200);
        const after = await request(baseUrl, "/api/v1/me", {
          headers: { cookie: cookiePair, "x-forwarded-for": signInIp },
        });
        equals("signed-out session is rejected", after.status, 401);
      }
    } else {
      pass("SEED_DEMO_PASSWORD not set; live sign-in cookie check skipped");
    }

    // ---------------------------------------------------------------------
    section("External media URL allowlist and static model assets");
    const validImageUrls = [
      "https://i.ibb.co/abc123/executive-desk.webp",
      "https://i.ibb.co/AbC9/desk_2-final.png",
      "/fallback/executive-desk.svg",
    ];
    for (const value of validImageUrls) {
      check(`accepts ${value}`, productImageUrlSchema.safeParse(value).success);
    }
    const rejectedImageUrls = [
      "http://i.ibb.co/abc123/desk.png",
      "https://evil.example/desk.png",
      "https://i.ibb.co.evil.example/abc/desk.png",
      "https://sub.i.ibb.co/abc/desk.png",
      "https://i.ibb.co/abc/desk.png?x=1",
      "https://127.0.0.1/desk.png",
      "http://localhost:4000/desk.png",
      "javascript:alert(1)",
      "data:image/svg+xml,<svg></svg>",
      "file:///etc/passwd",
      "/fallback/../secrets.svg",
      "/fallback/desk.svg?download=1",
      "/models/executive-desk.glb",
    ];
    for (const value of rejectedImageUrls) {
      check(`rejects ${value}`, !productImageUrlSchema.safeParse(value).success);
    }
    check(
      "public model asset is a read-only static /models/*.glb path",
      desk.model !== null && /^\/models\/[a-z0-9-]+\.glb$/.test(desk.model.url),
      desk.model?.url ?? "no model",
    );
    const adminPassword = process.env.SEED_ADMIN_PASSWORD;
    if (adminPassword) {
      const adminIp = "198.51.100.89";
      const adminSignIn = await request(baseUrl, "/api/v1/auth/sign-in/email", {
        body: { email: "admin@furnigrid.pk", password: adminPassword },
        headers: { origin: allowedOrigin, "x-forwarded-for": adminIp },
      });
      equals("seeded admin sign-in succeeds", adminSignIn.status, 200);
      const adminCookie = adminSignIn.setCookie.find((c) => c.includes("session_token"));
      if (adminCookie) {
        const cookiePair = adminCookie.split(";")[0] ?? "";
        for (const badImage of [
          "http://127.0.0.1/internal.png",
          "https://evil.example/desk.png",
          "javascript:alert(1)",
        ]) {
          const create = await request(baseUrl, "/api/v1/admin/products", {
            body: {
              name: "Security Verify Piece",
              slug: `security-verify-${Date.now()}`,
              description: "Should never be persisted.",
              category: "desks",
              basePriceMinor: 100_000,
              imageUrl: badImage,
            },
            headers: { origin: allowedOrigin, cookie: cookiePair, "x-forwarded-for": adminIp },
          });
          equals(`admin product create rejects ${badImage}`, create.status, 400);
          equals("rejected image is a validation error", errorCode(create), "VALIDATION_ERROR");
        }
        await request(baseUrl, "/api/v1/auth/sign-out", {
          method: "POST",
          headers: { origin: allowedOrigin, cookie: cookiePair, "x-forwarded-for": adminIp },
        });
      }
      const leaked = await prisma.product.count({
        where: { slug: { startsWith: "security-verify-" } },
      });
      equals("rejected admin writes persisted nothing", leaked, 0);
    } else {
      pass("SEED_ADMIN_PASSWORD not set; admin image rejection check skipped");
    }

    // ---------------------------------------------------------------------
    section("Secrets hygiene and client bundle scan");
    const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
    const envExample = readFileSync(join(repoRoot, ".env.example"), "utf8");
    const exampleValues = new Map<string, string>();
    for (const line of envExample.split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (match) exampleValues.set(match[1]!, match[2]!.trim());
    }
    for (const secretName of [
      "BETTER_AUTH_SECRET",
      "GROQ_API_KEY",
      "IMGBB_API_KEY",
      "DATABASE_URL",
      "DIRECT_URL",
      "SHADOW_DATABASE_URL",
      "SEED_ADMIN_PASSWORD",
      "SEED_DEMO_PASSWORD",
    ]) {
      check(`.env.example leaves ${secretName} empty`, exampleValues.get(secretName) === "");
    }
    check(
      "no credential-like value is committed in .env.example",
      !/gsk_[A-Za-z0-9]|postgres(?:ql)?:\/\/[^\s]+:[^\s]+@/.test(envExample),
    );
    try {
      const tracked = execFileSync("git", ["ls-files", ".env", ".env.local", "apps/*/.env*"], {
        cwd: repoRoot,
        encoding: "utf8",
      })
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      check("no local .env file is tracked by git", tracked.length === 0, tracked.join(", "));
    } catch {
      pass("git not available; tracked env file check skipped");
    }

    const staticDir = join(repoRoot, "apps", "web", ".next", "static");
    if (existsSync(staticDir)) {
      const bundleFiles = filesUnder(staticDir).filter((file) =>
        /\.(?:js|css|json|txt)$/i.test(file),
      );
      check("client bundle files were found", bundleFiles.length > 0, `${bundleFiles.length}`);
      const secretValues = [
        ["GROQ_API_KEY", process.env.GROQ_API_KEY],
        ["BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET],
        ["DATABASE_URL", process.env.DATABASE_URL],
        ["DIRECT_URL", process.env.DIRECT_URL],
        ["IMGBB_API_KEY", process.env.IMGBB_API_KEY],
        ["SEED_ADMIN_PASSWORD", process.env.SEED_ADMIN_PASSWORD],
        ["SEED_DEMO_PASSWORD", process.env.SEED_DEMO_PASSWORD],
      ].filter((entry): entry is [string, string] => Boolean(entry[1]) && entry[1]!.length >= 8);
      let leakedValue: string | null = null;
      for (const file of bundleFiles) {
        const contents = readFileSync(file, "utf8");
        for (const [name, value] of secretValues) {
          if (contents.includes(value)) {
            leakedValue = `${name} leaked in ${file.slice(repoRoot.length)}`;
            break;
          }
        }
        if (leakedValue) break;
      }
      check(
        `no secret env value appears in ${bundleFiles.length} client bundle files`,
        leakedValue === null,
        leakedValue ?? "",
      );
      // The sign-in page intentionally shows the seed variable *names* as
      // documentation; no other server secret name may reach client code.
      const secretNames = [
        "GROQ_API_KEY",
        "BETTER_AUTH_SECRET",
        "IMGBB_API_KEY",
        "DATABASE_URL",
        "DIRECT_URL",
      ];
      let leakedName: string | null = null;
      for (const file of bundleFiles.filter((f) => /\.(?:js|css)$/i.test(f))) {
        const contents = readFileSync(file, "utf8");
        for (const name of secretNames) {
          if (contents.includes(name)) {
            leakedName = `${name} referenced in ${file.slice(repoRoot.length)}`;
            break;
          }
        }
        if (leakedName) break;
      }
      check(
        "no server secret variable name appears in client JS/CSS",
        leakedName === null,
        leakedName ?? "",
      );
    } else {
      fail("client bundle scan", "apps/web/.next/static is missing; run `pnpm build` first");
    }

    // ---------------------------------------------------------------------
    section("Warm API p95 latency (SRS NFR-PERF-03/04)");
    if (inProcess) resetRateLimits();
    const perfIp = "198.51.100.120";
    const warmup = async (path: string, options: RequestOptions) => {
      for (let index = 0; index < 3; index += 1) {
        await request(baseUrl, path, options);
      }
    };
    const measure = async (path: string, options: RequestOptions, samples = 20) => {
      const times: number[] = [];
      for (let index = 0; index < samples; index += 1) {
        const started = performance.now();
        const reply = await request(baseUrl, path, options);
        times.push(performance.now() - started);
        if (reply.status !== 200) {
          fail(
            `latency sample ${path}`,
            `unexpected status ${reply.status}: ${reply.rawBody.slice(0, 160)}`,
          );
        }
      }
      return times;
    };

    const listOptions = { ip: perfIp };
    await warmup("/api/v1/products?limit=3", listOptions);
    const catalogueTimes = await measure("/api/v1/products?limit=3", listOptions);
    // Warm the detail query path too; the very first execution of a new query
    // shape pays a one-time driver/plan cost that is not part of warm p95.
    await warmup("/api/v1/products/executive-desk", listOptions);
    const productTimes = await measure("/api/v1/products/executive-desk", listOptions);
    const validateOptions = {
      ip: perfIp,
      body: pricingPayload,
      headers: { origin: allowedOrigin },
    };
    await warmup("/api/v1/configurations/validate", validateOptions);
    const validateTimes = await measure("/api/v1/configurations/validate", validateOptions);
    await warmup("/api/v1/pricing/estimate", validateOptions);
    const pricingTimes = await measure("/api/v1/pricing/estimate", validateOptions);

    const catalogueP95 = p95(catalogueTimes);
    const productP95 = p95(productTimes);
    const validateP95 = p95(validateTimes);
    const pricingP95 = p95(pricingTimes);
    console.log(
      `  info warm p95: catalogue ${catalogueP95.toFixed(1)} ms, product ${productP95.toFixed(1)} ms, validate ${validateP95.toFixed(1)} ms, pricing ${pricingP95.toFixed(1)} ms`,
    );
    check("catalogue list p95 ≤ 500 ms", catalogueP95 <= 500, `${catalogueP95.toFixed(1)} ms`);
    check("product/config detail p95 ≤ 500 ms", productP95 <= 500, `${productP95.toFixed(1)} ms`);
    check(
      "configuration validate p95 ≤ 500 ms",
      validateP95 <= 500,
      `${validateP95.toFixed(1)} ms`,
    );
    check("pricing estimate p95 ≤ 300 ms", pricingP95 <= 300, `${pricingP95.toFixed(1)} ms`);
  } finally {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server?.close((error) => (error ? reject(error) : resolve())),
      );
    }
    await disconnectPrisma();
  }
}

function demoEmail(): string {
  return "demo@furnigrid.pk";
}

try {
  await main();
} catch (error) {
  console.error("verify-security crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
