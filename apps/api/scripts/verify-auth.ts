/**
 * End-to-end authentication and role verification for Day 3.
 *
 * Run: pnpm auth:verify
 * Through the Next.js proxy instead: pnpm auth:verify --base-url http://localhost:3000
 *
 * By default it boots the real Express app on an ephemeral port, then drives
 * the actual Better Auth endpoints with a cookie jar. It checks the HTTP
 * contract, the cookie attributes, the persisted session rows, and the
 * customer/admin boundary. Read-only apart from accounts it creates and
 * deletes itself.
 */

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { disconnectPrisma, getPrisma } from "@furnigrid/database";

import { createApp } from "../src/app.js";
import { env } from "../src/env.js";

type Row = Record<string, unknown>;
type Json = Record<string, unknown> | null;

const failures: string[] = [];
let passes = 0;

function pass(label: string) {
  passes += 1;
  console.log(`  ok   ${label}`);
}

function fail(label: string, detail: string) {
  failures.push(`${label} — ${detail}`);
  console.log(`  FAIL ${label} — ${detail}`);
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

class CookieJar {
  private cookies = new Map<string, string>();

  absorb(response: Response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair, ...attributes] = raw.split(";");
      const separator = pair.indexOf("=");
      if (separator < 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired =
        value === "" || attributes.some((attribute) => /^max-age=0$/i.test(attribute.trim()));
      if (expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  header(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  hasSessionCookie(): boolean {
    return [...this.cookies.keys()].some((name) => name.includes("session_token"));
  }

  get size(): number {
    return this.cookies.size;
  }
}

type Reply = {
  status: number;
  body: Json;
  rawBody: string;
  setCookie: string[];
};

async function call(
  baseUrl: string,
  jar: CookieJar,
  path: string,
  init: RequestInit & { origin?: string | null } = {},
): Promise<Reply> {
  const headers = new Headers(init.headers);
  const { origin = env.webOrigin, ...rest } = init;

  if (origin) headers.set("origin", origin);
  if (jar.size > 0) headers.set("cookie", jar.header());
  if (rest.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (!headers.has("user-agent")) headers.set("user-agent", "FurniGrid-Verify/1.0");
  if (!headers.has("x-forwarded-for")) headers.set("x-forwarded-for", "203.0.113.7");

  const response = await fetch(new URL(path, baseUrl), {
    ...rest,
    headers,
    redirect: "manual",
  });

  jar.absorb(response);

  const rawBody = await response.text();
  let body: Json = null;
  if (rawBody) {
    try {
      body = JSON.parse(rawBody) as Json;
    } catch {
      body = null;
    }
  }

  return { status: response.status, body, rawBody, setCookie: response.headers.getSetCookie() };
}

function errorCode(reply: Reply): unknown {
  const error = reply.body?.error as Row | undefined;
  return error?.code;
}

function errorMessage(reply: Reply): unknown {
  const error = reply.body?.error as Row | undefined;
  return error?.message ?? reply.body?.message;
}

async function signIn(
  baseUrl: string,
  jar: CookieJar,
  email: string,
  password: string,
  origin?: string | null,
): Promise<Reply> {
  return call(baseUrl, jar, "/api/v1/auth/sign-in/email", {
    method: "POST",
    body: JSON.stringify({ email, password }),
    origin,
  });
}

async function main() {
  const baseUrlArgIndex = process.argv.indexOf("--base-url");
  const externalBaseUrl = baseUrlArgIndex >= 0 ? process.argv[baseUrlArgIndex + 1] : undefined;

  let server: ReturnType<typeof createServer> | undefined;
  let baseUrl: string;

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
  const demoEmail = "demo@furnigrid.pk";
  const adminEmail = "admin@furnigrid.pk";
  const demoPassword = process.env.SEED_DEMO_PASSWORD ?? "";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "";

  if (!demoPassword || !adminPassword) {
    console.error("verify-auth: SEED_DEMO_PASSWORD and SEED_ADMIN_PASSWORD are required.");
    process.exit(1);
  }

  const signupEmail = `verify-${randomUUID()}@furnigrid.test`;
  const signupPassword = `Verify-${randomUUID().slice(0, 8)}-pass`;

  try {
    section("Reachability");
    const health = await call(baseUrl, new CookieJar(), "/api/v1/health");
    equals("health is 200", health.status, 200);
    check(
      "database is up",
      (health.body?.db as string | undefined) === "up",
      `db=${String(health.body?.db)}`,
    );

    section("Anonymous access is rejected");
    const anonymousJar = new CookieJar();
    const anonymousMe = await call(baseUrl, anonymousJar, "/api/v1/me");
    equals("/me without a cookie", anonymousMe.status, 401);
    equals("/me error code", errorCode(anonymousMe), "UNAUTHENTICATED");
    check(
      "error carries a request id",
      typeof (anonymousMe.body?.error as Row | undefined)?.requestId === "string",
    );

    const anonymousAdmin = await call(baseUrl, anonymousJar, "/api/v1/admin/overview");
    equals("/admin/overview without a cookie", anonymousAdmin.status, 401);

    const anonymousSession = await call(baseUrl, anonymousJar, "/api/v1/auth/get-session");
    equals("get-session without a cookie", anonymousSession.status, 200);
    equals("get-session body", anonymousSession.body, null);

    section("Sign-in rejects bad credentials without leaking accounts");
    const wrongJar = new CookieJar();
    const unknownEmail = await signIn(
      baseUrl,
      wrongJar,
      `missing-${randomUUID()}@furnigrid.test`,
      "not-the-password",
    );
    const wrongPassword = await signIn(baseUrl, wrongJar, demoEmail, "not-the-password");

    equals("unknown email", unknownEmail.status, 401);
    equals("wrong password", wrongPassword.status, 401);
    equals(
      "same message for both (no user enumeration)",
      errorMessage(unknownEmail),
      errorMessage(wrongPassword),
    );
    check("no session cookie on failure", !wrongJar.hasSessionCookie());

    section("Customer sign-in");
    const demoJar = new CookieJar();
    const demoLogin = await signIn(baseUrl, demoJar, demoEmail, demoPassword);
    equals("demo sign-in", demoLogin.status, 200);
    const demoUser = (demoLogin.body?.user ?? null) as Row | null;
    equals("demo email", demoUser?.email, demoEmail);
    check("session cookie was set", demoJar.hasSessionCookie());
    check(
      "sign-in response never contains a password hash",
      !demoLogin.rawBody.toLowerCase().includes("password"),
    );
    check(
      "sign-in JSON omits the raw session token",
      !demoLogin.rawBody.includes('"token"'),
      demoLogin.rawBody.slice(0, 200),
    );

    const sessionCookie = demoLogin.setCookie.find((cookie) => cookie.includes("session_token"));
    const cookieText = (sessionCookie ?? "").toLowerCase();
    check("cookie is HttpOnly", cookieText.includes("httponly"));
    check("cookie is SameSite=Lax", cookieText.includes("samesite=lax"));
    check("cookie path is /", cookieText.includes("path=/"));
    check("cookie is not Secure on http", !cookieText.includes("secure"));

    const demoSession = await call(baseUrl, demoJar, "/api/v1/auth/get-session");
    equals("get-session with cookie", demoSession.status, 200);
    const sessionUser = (demoSession.body?.user ?? null) as Row | null;
    const sessionInfo = (demoSession.body?.session ?? null) as Row | null;
    equals("session role", sessionUser?.role, "CUSTOMER");
    check("session id present", typeof sessionInfo?.id === "string");
    check("token is not echoed in JSON", !demoSession.rawBody.includes('"token"'));

    const expiresAt = new Date(String(sessionInfo?.expiresAt ?? ""));
    check(
      "session expires in the future",
      Number.isFinite(expiresAt.getTime()) && expiresAt.getTime() > Date.now(),
      String(sessionInfo?.expiresAt),
    );

    const storedSession = sessionInfo?.id
      ? await prisma.session.findUnique({ where: { id: String(sessionInfo.id) } })
      : null;
    check("session row persisted", storedSession !== null);
    equals("session row owner", storedSession?.userId, sessionUser?.id);
    check(
      "ip address recorded",
      storedSession?.ipAddress === "203.0.113.7",
      String(storedSession?.ipAddress),
    );
    check(
      "user agent recorded",
      typeof storedSession?.userAgent === "string" &&
        storedSession.userAgent.includes("FurniGrid-Verify"),
      String(storedSession?.userAgent),
    );

    section("Customer profile and role boundary");
    const demoMe = await call(baseUrl, demoJar, "/api/v1/me");
    equals("/me as demo", demoMe.status, 200);
    const meUser = (demoMe.body?.user ?? null) as Row | null;
    const meWorkspace = (demoMe.body?.workspace ?? null) as Row | null;
    equals("me role", meUser?.role, "CUSTOMER");
    equals("me workspace slug", meWorkspace?.slug, "furnigrid");
    equals("me currency", meWorkspace?.currency, "PKR");
    check("me never returns a password field", !demoMe.rawBody.toLowerCase().includes("password"));

    const demoAdmin = await call(baseUrl, demoJar, "/api/v1/admin/overview");
    equals("customer is rejected from admin", demoAdmin.status, 403);
    equals("customer admin error code", errorCode(demoAdmin), "FORBIDDEN");

    section("Cross-origin sign-in is refused");
    const evilJar = new CookieJar();
    const evilLogin = await signIn(
      baseUrl,
      evilJar,
      demoEmail,
      demoPassword,
      "http://evil.example",
    );
    check(
      "foreign Origin is rejected",
      evilLogin.status === 403 || evilLogin.status === 401,
      `status ${evilLogin.status}`,
    );
    check("no cookie issued to the foreign origin", !evilJar.hasSessionCookie());

    section("Sign-out clears the session");
    const demoSignOut = await call(baseUrl, demoJar, "/api/v1/auth/sign-out", { method: "POST" });
    equals("sign-out", demoSignOut.status, 200);
    check("client cookie cleared", !demoJar.hasSessionCookie());

    const afterSignOut = await call(baseUrl, demoJar, "/api/v1/me");
    equals("/me after sign-out", afterSignOut.status, 401);

    if (storedSession) {
      const deletedSession = await prisma.session.findUnique({ where: { id: storedSession.id } });
      check("session row deleted", deletedSession === null);
    }

    section("Admin sign-in and privileges");
    const adminJar = new CookieJar();
    const adminLogin = await signIn(baseUrl, adminJar, adminEmail, adminPassword);
    equals("admin sign-in", adminLogin.status, 200);
    equals(
      "admin email in response",
      ((adminLogin.body?.user ?? null) as Row | null)?.email,
      adminEmail,
    );

    const adminMe = await call(baseUrl, adminJar, "/api/v1/me");
    equals("/me as admin", adminMe.status, 200);
    equals("admin me role", ((adminMe.body?.user ?? null) as Row | null)?.role, "ADMIN");

    const overview = await call(baseUrl, adminJar, "/api/v1/admin/overview");
    equals("admin overview", overview.status, 200);
    const counts = overview.body ?? {};
    equals("overview products", counts.products, 3);
    equals("overview published", counts.publishedProducts, 3);
    equals("overview quotes", counts.quoteRequests, 2);
    equals("overview open quotes", counts.openQuoteRequests, 1);
    check(
      "overview customers is a count",
      typeof counts.customers === "number" && counts.customers >= 1,
      String(counts.customers),
    );

    section("Sign-up creates a CUSTOMER");
    const signupJar = new CookieJar();
    const signup = await call(baseUrl, signupJar, "/api/v1/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({
        email: signupEmail,
        password: signupPassword,
        name: "Verify Customer",
      }),
    });
    equals("sign-up status", signup.status, 200);
    const signupUser = (signup.body?.user ?? null) as Row | null;
    equals("sign-up email", signupUser?.email, signupEmail);
    check(
      "sign-up JSON omits the raw session token",
      !signup.rawBody.includes('"token"'),
      signup.rawBody.slice(0, 200),
    );
    const membership = signupUser?.id
      ? await prisma.membership.findFirst({ where: { userId: String(signupUser.id) } })
      : null;
    check("sign-up created a membership", membership !== null);
    equals("sign-up role is CUSTOMER", membership?.role, "CUSTOMER");

    const signupMe = await call(baseUrl, signupJar, "/api/v1/me");
    equals("new customer /me", signupMe.status, 200);
    equals("new customer role", ((signupMe.body?.user ?? null) as Row | null)?.role, "CUSTOMER");

    const signupAdmin = await call(baseUrl, signupJar, "/api/v1/admin/overview");
    equals("new customer is rejected from admin", signupAdmin.status, 403);

    section("A missing workspace membership repairs itself");
    if (signupUser?.id) {
      await prisma.membership.deleteMany({ where: { userId: String(signupUser.id) } });
      const repairedMe = await call(baseUrl, signupJar, "/api/v1/me");
      equals("customer without membership still opens /me", repairedMe.status, 200);
      equals(
        "repaired /me role",
        ((repairedMe.body?.user ?? null) as Row | null)?.role,
        "CUSTOMER",
      );
      const repairedMembership = await prisma.membership.findFirst({
        where: { userId: String(signupUser.id) },
      });
      check("lazy repair recreated the membership", repairedMembership !== null);
      equals("repaired membership role", repairedMembership?.role, "CUSTOMER");
      const repairedAdmin = await call(baseUrl, signupJar, "/api/v1/admin/overview");
      equals("repaired customer is still rejected from admin", repairedAdmin.status, 403);
    }

    await call(baseUrl, signupJar, "/api/v1/auth/sign-out", { method: "POST" });

    section("Admin sign-out");
    await call(baseUrl, adminJar, "/api/v1/auth/sign-out", { method: "POST" });
    const adminAfterSignOut = await call(baseUrl, adminJar, "/api/v1/admin/overview");
    equals("admin after sign-out", adminAfterSignOut.status, 401);

    section("Cleanup");
    const deleted = await prisma.user.deleteMany({ where: { email: signupEmail } });
    equals("verification account removed", deleted.count, 1);
    const leftover = await prisma.user.findUnique({ where: { email: signupEmail } });
    check("verification account is gone", leftover === null);
  } finally {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server?.close((error) => (error ? reject(error) : resolve())),
      );
    }
    await disconnectPrisma();
  }
}

try {
  await main();
} catch (error) {
  console.error("verify-auth crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
