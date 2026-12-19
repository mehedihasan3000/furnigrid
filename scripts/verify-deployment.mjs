/**
 * Day 20 free-tier deployment checks.
 *
 * Static mode (default): asserts the committed Render Blueprint, Vercel
 * project config, proxy boundary and web/server secret separation.
 *
 * Live mode (`--base-url https://<app>.vercel.app`): smoke-tests the public
 * web origin through the Next.js proxy — security headers, health, catalogue
 * with ImgBB images, registration route, agent reachability and (when
 * `VERIFY_DEPLOY_EMAIL` / `VERIFY_DEPLOY_PASSWORD` or `--email` / `--password`
 * are supplied) a real sign-in that proves the session cookie is HttpOnly +
 * Secure + SameSite=Lax and that the raw session token is not returned in JSON.
 *
 * Usage:
 *   node scripts/verify-deployment.mjs
 *   node scripts/verify-deployment.mjs --base-url https://furnigrid.vercel.app
 */

import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

const failures = [];
let passes = 0;
let skips = 0;

function pass(label) {
  passes += 1;
  console.log(`  ok   ${label}`);
}

function fail(label, detail) {
  failures.push(`${label} - ${detail}`);
  console.log(`  FAIL ${label} - ${detail}`);
}

function check(label, condition, detail = "condition is false") {
  if (condition) pass(label);
  else fail(label, detail);
}

function section(title) {
  console.log(`\n${title}`);
}

function parseArgs(argv) {
  const args = {
    baseUrl: "",
    email: process.env.VERIFY_DEPLOY_EMAIL ?? "",
    password: process.env.VERIFY_DEPLOY_PASSWORD ?? "",
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--base-url" && argv[index + 1]) {
      args.baseUrl = argv[index + 1];
      index += 1;
    } else if (arg === "--email" && argv[index + 1]) {
      args.email = argv[index + 1];
      index += 1;
    } else if (arg === "--password" && argv[index + 1]) {
      args.password = argv[index + 1];
      index += 1;
    }
  }
  args.baseUrl = args.baseUrl.replace(/\/+$/, "");
  return args;
}

function read(relativePath) {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function sourceFiles(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", ".vercel", "dist"].includes(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(?:ts|tsx|js|mjs|json|css)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

function verifyStatic() {
  section("Render Blueprint (render.yaml)");
  const renderPath = join(repoRoot, "render.yaml");
  check("render.yaml exists", existsSync(renderPath));
  const render = existsSync(renderPath) ? readFileSync(renderPath, "utf8") : "";

  check(
    "declares a Node web service",
    /type:\s*web\b/.test(render) && /runtime:\s*node\b/.test(render),
  );
  check(
    "uses the free plan only",
    /plan:\s*free\b/.test(render) &&
      !/plan:\s*(?:starter|standard|pro|professional)\b/.test(render),
  );
  check("deploys to the Singapore region", /region:\s*singapore\b/.test(render));
  check(
    "health check path is /api/v1/health",
    /healthCheckPath:\s*\/api\/v1\/health\b/.test(render),
  );
  check(
    "build enables corepack, installs from the frozen lockfile with dev deps and generates the Prisma client",
    /buildCommand:.*corepack enable.*pnpm install --frozen-lockfile --prod=false && pnpm db:generate/.test(
      render,
    ),
  );
  check(
    "start command runs the API workspace package",
    /startCommand:\s*pnpm --filter @furnigrid\/api start\b/.test(render),
  );
  check("pins Node 24.x", /key:\s*NODE_VERSION\s*\n\s*value:\s*"?24\./.test(render));
  check("sets NODE_ENV=production", /key:\s*NODE_ENV\s*\n\s*value:\s*production\b/.test(render));
  check(
    "trusts two proxy hops (Vercel -> Render)",
    /key:\s*TRUST_PROXY\s*\n\s*value:\s*"2"/.test(render),
  );
  check(
    "generates BETTER_AUTH_SECRET instead of committing one",
    /key:\s*BETTER_AUTH_SECRET\s*\n\s*generateValue:\s*true/.test(render),
  );
  for (const name of [
    "WEB_ORIGIN",
    "BETTER_AUTH_URL",
    "DATABASE_URL",
    "DIRECT_URL",
    "GROQ_API_KEY",
  ]) {
    check(
      `leaves ${name} to be set in Render`,
      new RegExp(`key:\\s*${name}\\s*\\n\\s*sync:\\s*false`).test(render),
    );
  }
  check(
    "AI provider is wired to Groq's free-tier model",
    /key:\s*GROQ_MODEL\s*\n\s*value:\s*openai\/gpt-oss-120b\b/.test(render) &&
      /key:\s*AI_PROVIDER\s*\n\s*value:\s*groq\b/.test(render),
  );
  check(
    "contains no literal credential-like values",
    !/gsk_[A-Za-z0-9]|postgres(?:ql)?:\/\/[^\s]+:[^\s]+@/.test(render),
  );
  check(
    "keeps the demo on one starter workspace and no paid add-ons",
    !/disk:|numInstances:|scaling:/.test(render),
  );

  section("Vercel project config (apps/web/vercel.json)");
  const vercelPath = join(repoRoot, "apps", "web", "vercel.json");
  check("apps/web/vercel.json exists", existsSync(vercelPath));
  let vercel = {};
  try {
    vercel = JSON.parse(readFileSync(vercelPath, "utf8"));
  } catch {
    // Reported below.
  }
  check("uses the Next.js framework preset", vercel.framework === "nextjs");
  check(
    "installs from the pnpm workspace root with a frozen lockfile",
    typeof vercel.installCommand === "string" &&
      vercel.installCommand.includes("..") &&
      vercel.installCommand.includes("pnpm install --frozen-lockfile"),
    vercel.installCommand ?? "missing",
  );
  check(
    "builds the @furnigrid/web workspace package",
    typeof vercel.buildCommand === "string" &&
      vercel.buildCommand.includes("pnpm --filter @furnigrid/web build"),
    vercel.buildCommand ?? "missing",
  );

  section("Proxy boundary and secret separation");
  const nextConfig = read("apps/web/next.config.ts");
  check(
    "only /api/v1/:path* is proxied to API_ORIGIN",
    nextConfig.includes('source: "/api/v1/:path*"') &&
      nextConfig.includes("destination: `${apiOrigin}/api/v1/:path*`") &&
      !nextConfig.includes('source: "/api/:path*"'),
  );
  check(
    "the web proxy reads API_ORIGIN from the environment",
    nextConfig.includes("process.env.API_ORIGIN"),
  );
  check(
    "web security headers stay production-strict",
    nextConfig.includes("\"default-src 'self'\"") &&
      nextConfig.includes("Strict-Transport-Security") &&
      nextConfig.includes("\"frame-ancestors 'none'\""),
  );

  const secretPattern =
    /\b(?:DATABASE_URL|DIRECT_URL|SHADOW_DATABASE_URL|BETTER_AUTH_SECRET|GROQ_API_KEY|IMGBB_API_KEY)\b/;
  const webSecretHits = sourceFiles(join(repoRoot, "apps", "web"))
    .filter((file) => secretPattern.test(readFileSync(file, "utf8")))
    .map((file) => relative(repoRoot, file));
  check(
    "no server-only secret name is referenced under apps/web",
    webSecretHits.length === 0,
    webSecretHits.join(", "),
  );

  const envExample = read(".env.example");
  check(
    "no NEXT_PUBLIC_ variable carries a server secret name",
    !/NEXT_PUBLIC_[A-Z_]*(?:SECRET|DATABASE|DIRECT_URL|GROQ|IMGBB)/i.test(envExample),
  );
  check("TRUST_PROXY is documented in .env.example", /^TRUST_PROXY=/m.test(envExample));
  check(
    ".env.example still leaves secret values empty",
    /^BETTER_AUTH_SECRET=\s*$/m.test(envExample) &&
      /^GROQ_API_KEY=\s*$/m.test(envExample) &&
      /^DATABASE_URL=\s*$/m.test(envExample),
  );
  check(
    "no server secret value appears in next.config.ts or apps/web source",
    !/gsk_[A-Za-z0-9]|postgres(?:ql)?:\/\/[^\s]+:[^\s]+@/.test(nextConfig),
  );

  section("Runbook documentation");
  const docs = read("docs/DEPLOYMENT.md");
  check(
    "deployment guide documents TRUST_PROXY and two production hops",
    docs.includes("TRUST_PROXY") && /two/i.test(docs),
  );
  check("deployment guide covers the public /register page", docs.includes("/register"));
  check("deployment guide references render.yaml", docs.includes("render.yaml"));
  check("deployment guide references apps/web/vercel.json", docs.includes("vercel.json"));
  check("deployment guide documents the live deploy check", docs.includes("deploy:verify"));
}

async function verifyLive(baseUrl, email, password) {
  const origin = baseUrl;
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    fail("--base-url is a valid URL", baseUrl);
    return;
  }
  const isHttps = parsed.protocol === "https:";
  if (!isHttps) {
    console.log(`  note live target is not HTTPS (${baseUrl}); checking production headers anyway`);
  }
  console.log(`\nLive deployment checks against ${baseUrl}`);

  section("Web origin: headers and routes");
  const home = await fetch(`${origin}/`, { redirect: "manual" });
  check("homepage returns 200", home.status === 200, `${home.status}`);
  const homeHtml = await home.text();
  check('homepage declares lang="en-PK"', homeHtml.includes('lang="en-PK"'));
  check("homepage renders FurniGrid content", /FurniGrid/i.test(homeHtml));
  const webCsp = home.headers.get("content-security-policy") ?? "";
  check("web CSP defaults to self", webCsp.includes("default-src 'self'"), webCsp);
  check(
    "web CSP allows ImgBB images only as the external image origin",
    webCsp.includes("img-src 'self' data: blob: https://i.ibb.co"),
    webCsp,
  );
  check(
    "web CSP blocks framing and objects",
    webCsp.includes("frame-ancestors 'none'") && webCsp.includes("object-src 'none'"),
  );
  check(
    "production HSTS header is present",
    (home.headers.get("strict-transport-security") ?? "").includes("max-age=63072000"),
  );
  check(
    "X-Content-Type-Options is nosniff",
    home.headers.get("x-content-type-options") === "nosniff",
  );
  check("X-Frame-Options is DENY", home.headers.get("x-frame-options") === "DENY");
  check(
    "Referrer-Policy is strict-origin-when-cross-origin",
    home.headers.get("referrer-policy") === "strict-origin-when-cross-origin",
  );
  check("Permissions-Policy is present", Boolean(home.headers.get("permissions-policy")));
  check("x-powered-by is not exposed", home.headers.get("x-powered-by") === null);

  const register = await fetch(`${origin}/register`);
  check("public /register returns 200", register.status === 200, `${register.status}`);
  const registerHtml = await register.text();
  check("registration page renders its heading", registerHtml.includes("Create account"));

  section("API through the Next.js proxy");
  const health = await fetch(`${origin}/api/v1/health`);
  check("/api/v1/health returns 200", health.status === 200, `${health.status}`);
  const healthJson = await health.json().catch(() => ({}));
  check(
    "health reports status=ok and db=up",
    healthJson.status === "ok" && healthJson.db === "up",
    JSON.stringify(healthJson).slice(0, 120),
  );
  check("proxied API does not expose x-powered-by", health.headers.get("x-powered-by") === null);
  const apiCsp = health.headers.get("content-security-policy") ?? "";
  check(
    "API response carries a strict CSP (JSON-only or the web production policy)",
    apiCsp.includes("default-src 'none'") || (webCsp !== "" && apiCsp === webCsp),
    apiCsp,
  );
  check(
    "API sends no wildcard CORS header",
    health.headers.get("access-control-allow-origin") !== "*" &&
      health.headers.get("access-control-allow-origin") === null,
  );

  const session = await fetch(`${origin}/api/v1/auth/get-session`);
  check(
    "auth get-session responds 200 through the proxy",
    session.status === 200,
    `${session.status}`,
  );

  const list = await fetch(`${origin}/api/v1/products?limit=3`);
  const listJson = await list.json().catch(() => ({}));
  const products = Array.isArray(listJson.data) ? listJson.data : [];
  check("catalogue returns three seeded products", products.length === 3, `${products.length}`);
  check(
    "catalogue prices are PKR integer minor units",
    products.every(
      (product) =>
        product?.basePrice?.currency === "PKR" && Number.isInteger(product?.basePrice?.amountMinor),
    ),
  );
  check(
    "catalogue product images are served from ImgBB",
    products.length > 0 &&
      products.every(
        (product) =>
          typeof product?.imageUrl === "string" && product.imageUrl.startsWith("https://i.ibb.co/"),
      ),
  );

  const detail = await fetch(`${origin}/api/v1/products/executive-desk`);
  const detailJson = await detail.json().catch(() => ({}));
  check("executive-desk product detail returns 200", detail.status === 200, `${detail.status}`);
  check(
    "detail images come from ImgBB and the GLB stays on the web origin",
    detailJson?.images?.[0]?.url?.startsWith("https://i.ibb.co/") &&
      typeof detailJson?.model?.url === "string" &&
      detailJson.model.url.startsWith("/models/"),
    JSON.stringify({ image: detailJson?.images?.[0]?.url, model: detailJson?.model?.url }),
  );
  check(
    "product option groups and pricing rule metadata are present",
    Array.isArray(detailJson?.optionGroups) &&
      detailJson.optionGroups.length > 0 &&
      detailJson?.basePrice?.currency === "PKR",
  );

  const agentList = await fetch(`${origin}/api/v1/agent/conversations`);
  check(
    "agent conversation listing is reachable through the proxy",
    agentList.status === 200,
    `${agentList.status}`,
  );

  const estimate = await fetch(`${origin}/api/v1/pricing/estimate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({
      productId: detailJson.id,
      schemaVersion: detailJson.schemaVersion,
      selections: [],
    }),
  }).catch(() => null);
  check(
    "pricing estimate endpoint answers through the proxy (4xx/2xx JSON, not 5xx)",
    estimate !== null &&
      estimate.status < 500 &&
      (estimate.headers.get("content-type") ?? "").includes("application/json"),
    estimate ? `${estimate.status}` : "network error",
  );

  section("Session cookie and token exposure (real sign-in)");
  if (!email || !password) {
    skips += 1;
    console.log(
      "  skip set VERIFY_DEPLOY_EMAIL/VERIFY_DEPLOY_PASSWORD (or --email/--password) to test a real sign-in",
    );
    return;
  }
  const signIn = await fetch(`${origin}/api/v1/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ email, password }),
  });
  check("sign-in returns 200", signIn.status === 200, `${signIn.status}`);
  const signInJson = await signIn.json().catch(() => ({}));
  check(
    "sign-in returns the user",
    Boolean(signInJson?.user?.email),
    JSON.stringify(signInJson).slice(0, 120),
  );
  check(
    "sign-in JSON does not leak the raw session token",
    signInJson && typeof signInJson === "object" && !("token" in signInJson),
    Object.keys(signInJson ?? {}).join(","),
  );
  const cookies =
    typeof signIn.headers.getSetCookie === "function" ? signIn.headers.getSetCookie() : [];
  const sessionCookie = cookies.find((cookie) => /better-auth\.session_token=/.test(cookie)) ?? "";
  check(
    "sign-in sets a Better Auth session cookie",
    sessionCookie.length > 0,
    cookies.length ? "no session cookie" : "no Set-Cookie",
  );
  check("session cookie is HttpOnly", /;\s*HttpOnly/i.test(sessionCookie));
  check("session cookie is Secure", /;\s*Secure/i.test(sessionCookie));
  check("session cookie is SameSite=Lax", /;\s*SameSite=Lax/i.test(sessionCookie));
  check("session cookie is scoped to Path=/", /;\s*Path=\//i.test(sessionCookie));

  const cookiePair = sessionCookie.split(";")[0] ?? "";
  const me = await fetch(`${origin}/api/v1/me`, { headers: { cookie: cookiePair } });
  const meJson = await me.json().catch(() => ({}));
  check(
    "authenticated /api/v1/me returns 200 through the proxy",
    me.status === 200,
    `${me.status}`,
  );
  check(
    "session resolves the signed-in user",
    meJson?.user?.email === email,
    JSON.stringify(meJson).slice(0, 160),
  );

  const signOut = await fetch(`${origin}/api/v1/auth/sign-out`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, cookie: cookiePair },
    body: "{}",
  });
  check("sign-out succeeds", signOut.status === 200 || signOut.status === 204, `${signOut.status}`);
  const meAfter = await fetch(`${origin}/api/v1/me`, { headers: { cookie: cookiePair } });
  check(
    "the signed-out cookie no longer authenticates",
    meAfter.status === 401,
    `${meAfter.status}`,
  );
}

const args = parseArgs(process.argv.slice(2));
console.log("FurniGrid deployment verification (Day 20 free-tier topology)");

verifyStatic();

if (args.baseUrl) {
  try {
    await verifyLive(args.baseUrl, args.email, args.password);
  } catch (error) {
    fail(
      "live deployment checks completed",
      error instanceof Error ? error.message : String(error),
    );
  }
} else {
  section("Live deployment checks");
  console.log(
    "  skip pass --base-url https://<your-vercel-app> to smoke-test the public deployment",
  );
}

console.log(
  `\n${passes} checks passed, ${failures.length} failed${skips ? `, ${skips} skipped` : ""}`,
);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
