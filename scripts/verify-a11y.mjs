/**
 * Day 18 accessibility, performance, and browser security verification
 * (SRS A§11.3, A§11.4, A§12.1, A§14.4, NFR-PERF-01/02/05/06).
 *
 * Run against a running dev stack (pnpm dev):
 *   pnpm a11y:verify
 *   node scripts/verify-a11y.mjs --base-url http://localhost:3000
 *
 * Drives real Chrome/Edge through playwright-core with axe-core. It checks:
 * - every public route passes axe WCAG 2.2 AA + best-practice at mobile,
 *   tablet, and desktop widths, with one main/header/footer/h1 each,
 * - signed-in customer and admin routes pass axe when the seeded passwords
 *   are available,
 * - reduced-motion mode keeps content visible and disables animations,
 * - skip link, focus indicators, mobile drawer focus return, login error
 *   association, and keyboard option selection in the studio,
 * - web security headers (CSP, nosniff, frame denial, referrer policy),
 * - warm homepage LCP <= 2.5 s, no 3D model/agent calls on the homepage,
 *   3D loads only when the preview nears the viewport, and the configurator
 *   stays usable while the 3D model is delayed or fails.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";

const AXE_PATH = fileURLToPath(new URL("../node_modules/axe-core/axe.min.js", import.meta.url));
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

const PUBLIC_ROUTES = [
  "/",
  "/collections",
  "/collections?category=desks",
  "/products/executive-desk",
  "/products/lahore-lounge-chair",
  "/products/multan-side-table",
  "/login",
  "/register",
  "/account",
  "/admin",
  "/this-piece-does-not-exist",
];
const KEY_ROUTES = [
  "/",
  "/collections",
  "/products/executive-desk",
  "/login",
  "/register",
  "/account",
  "/admin",
];
const AUDIT_WIDTHS = [
  { width: 360, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

const failures = [];
let passes = 0;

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

function equals(label, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) pass(label);
  else fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function section(title) {
  console.log(`\n${title}`);
}

function normalizeText(value) {
  return (value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseArgs(argv) {
  let baseUrl = "http://localhost:3000";
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--base-url" && argv[index + 1]) {
      baseUrl = argv[index + 1];
      index += 1;
    }
  }
  return { baseUrl: baseUrl.replace(/\/+$/, "") };
}

function readLocalEnv() {
  const values = {};
  try {
    for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (match) values[match[1]] = match[2].replace(/^"|"$/g, "");
    }
  } catch {
    // Optional: signed-in checks are skipped when the file is absent.
  }
  return { ...values, ...process.env };
}

async function launchBrowser() {
  const attempts = [];
  if (process.env.CHROME_PATH) attempts.push({ executablePath: process.env.CHROME_PATH });
  attempts.push({ channel: "chrome" }, { channel: "msedge" });
  let lastError;
  for (const options of attempts) {
    try {
      return await chromium.launch({ headless: true, ...options });
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `Could not launch Chrome or Edge through playwright-core: ${lastError?.message ?? "unknown error"}`,
  );
}

async function waitForRouteReady(page, baseUrl, route) {
  await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.locator("main").waitFor({ timeout: 30_000 });
  if (route.startsWith("/products/executive-desk") || route.startsWith("/products/lahore")) {
    if (route === "/products/executive-desk") {
      await page.locator('[data-price-status="valid"]').waitFor({ timeout: 45_000 });
      await page.locator("[data-agent-panel]").waitFor({ timeout: 30_000 });
    }
  }
  if (route.startsWith("/account") || route.startsWith("/admin")) {
    // The account/admin shells and list panels fetch their data client-side;
    // wait for those requests before auditing the rendered state.
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  }
  // Let page-enter/motion-card animations settle so contrast sees final colors
  // even when a client-fetched card mounts after the initial route paint.
  await page.evaluate(async () => {
    const running = document
      .getAnimations()
      .map((animation) => animation.finished.catch(() => undefined));
    await Promise.race([
      Promise.all(running),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]);
  });
  await page.waitForTimeout(150);
}

async function runAxe(page) {
  await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async (tags) => {
    const results = await window.axe.run(document, {
      runOnly: { type: "tag", values: tags },
    });
    return results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.slice(0, 3).map((node) => ({
        target: node.target,
        html: (node.html ?? "").slice(0, 160),
        summary: (node.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 220),
      })),
    }));
  }, AXE_TAGS);
}

async function auditAxe(page, label) {
  const violations = await runAxe(page);
  if (violations.length === 0) {
    pass(`${label} passes axe (${AXE_TAGS.join(", ")})`);
    return;
  }
  const detail = violations
    .map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.nodes
          .map((node) => `${node.target.join(" ")} -> ${node.summary || node.html}`)
          .join(" | ")}`,
    )
    .join(" ;; ");
  fail(`${label} passes axe (${violations.length} rule violation(s))`, detail);
}

async function checkPageStructure(page, label) {
  const structure = await page.evaluate(() => ({
    mains: document.querySelectorAll("main").length,
    headers: document.querySelectorAll("header").length,
    footers: document.querySelectorAll("footer").length,
    h1s: document.querySelectorAll("h1").length,
    skipLink: document.querySelector('a[href="#main"]')?.textContent?.trim() === "Skip to content",
    lang: document.documentElement.lang,
    // Dashboard routes own the full viewport and deliberately omit the
    // storefront header/footer, so only their in-app header is required.
    dashboard: /^\/(account|admin)(\/|$)/.test(location.pathname),
  }));
  check(
    `${label} has landmarks, one h1, skip link, lang`,
    structure.mains === 1 &&
      (structure.dashboard || (structure.headers >= 1 && structure.footers >= 1)) &&
      structure.h1s === 1 &&
      structure.skipLink &&
      structure.lang === "en-PK",
    JSON.stringify(structure),
  );
}

async function signIn(page, baseUrl, email, password, expectedPath = "/account") {
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle", timeout: 60_000 });
  // Make sure the client form has hydrated before typing into controlled inputs.
  await page.waitForTimeout(300);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(`**${expectedPath}`, { timeout: 30_000 });
  await page.locator("main").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
}

async function main() {
  const { baseUrl } = parseArgs(process.argv);
  const localEnv = readLocalEnv();
  console.log(`Verifying accessibility, performance, and headers against ${baseUrl}`);

  const browser = await launchBrowser();

  try {
    // ---------------------------------------------------------------------
    section("Web security headers and CSP");
    const response = await fetch(`${baseUrl}/`, { redirect: "manual" });
    const csp = response.headers.get("content-security-policy") ?? "";
    equals("homepage is 200", response.status, 200);
    check("CSP is present", csp.length > 0, csp);
    check("CSP defaults to self", csp.includes("default-src 'self'"), csp);
    check(
      "CSP restricts images to self/data/blob/ImgBB",
      csp.includes("img-src 'self' data: blob: https://i.ibb.co"),
      csp,
    );
    check("CSP blocks framing", csp.includes("frame-ancestors 'none'"), csp);
    check("CSP restricts connect-src to self (+dev ws)", /connect-src 'self'/.test(csp), csp);
    check("CSP blocks plugins/objects", csp.includes("object-src 'none'"), csp);
    equals(
      "X-Content-Type-Options is nosniff",
      response.headers.get("x-content-type-options"),
      "nosniff",
    );
    equals("X-Frame-Options is DENY", response.headers.get("x-frame-options"), "DENY");
    equals(
      "Referrer-Policy is strict-origin-when-cross-origin",
      response.headers.get("referrer-policy"),
      "strict-origin-when-cross-origin",
    );
    check(
      "Permissions-Policy is present",
      (response.headers.get("permissions-policy") ?? "").includes("camera=()"),
    );
    check("x-powered-by is not exposed", response.headers.get("x-powered-by") === null);

    // ---------------------------------------------------------------------
    section("Route accessibility audit (axe WCAG 2.2 AA + best practice)");
    for (const route of PUBLIC_ROUTES) {
      const widths = KEY_ROUTES.includes(route) ? AUDIT_WIDTHS : [AUDIT_WIDTHS[2]];
      for (const viewport of widths) {
        const context = await browser.newContext({ viewport });
        const page = await context.newPage();
        page.setDefaultTimeout(45_000);
        const label = `${route} at ${viewport.width}px`;
        await waitForRouteReady(page, baseUrl, route);
        await checkPageStructure(page, label);
        await auditAxe(page, label);
        await context.close();
      }
    }

    // ---------------------------------------------------------------------
    section("Signed-in accessibility audit");
    const demoPassword = localEnv.SEED_DEMO_PASSWORD;
    const adminPassword = localEnv.SEED_ADMIN_PASSWORD;
    if (demoPassword) {
      const customerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const customerPage = await customerContext.newPage();
      customerPage.setDefaultTimeout(45_000);
      await signIn(customerPage, baseUrl, "demo@furnigrid.pk", demoPassword);
      for (const route of ["/account", "/account/designs", "/account/quotes"]) {
        await waitForRouteReady(customerPage, baseUrl, route);
        const label = `${route} signed-in customer`;
        await checkPageStructure(customerPage, label);
        await auditAxe(customerPage, label);
      }
      await customerContext.close();
    } else {
      pass("SEED_DEMO_PASSWORD not set; signed-in customer audit skipped");
    }

    if (adminPassword) {
      const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const adminPage = await adminContext.newPage();
      adminPage.setDefaultTimeout(45_000);
      await signIn(adminPage, baseUrl, "admin@furnigrid.pk", adminPassword, "/admin");
      for (const viewport of [
        { width: 360, height: 844 },
        { width: 1440, height: 900 },
      ]) {
        await adminPage.setViewportSize(viewport);
        await waitForRouteReady(adminPage, baseUrl, "/admin");
        const label = `/admin signed-in admin at ${viewport.width}px`;
        await checkPageStructure(adminPage, label);
        await auditAxe(adminPage, label);
      }
      await adminContext.close();
    } else {
      pass("SEED_ADMIN_PASSWORD not set; signed-in admin audit skipped");
    }

    // ---------------------------------------------------------------------
    section("Reduced motion");
    const reducedContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    const reducedPage = await reducedContext.newPage();
    reducedPage.setDefaultTimeout(45_000);
    for (const route of ["/", "/products/executive-desk"]) {
      await waitForRouteReady(reducedPage, baseUrl, route);
      const motion = await reducedPage.evaluate(() => {
        const animated = [
          ...document.querySelectorAll(
            ".motion-page, .motion-card, .motion-proposal, .motion-panel",
          ),
        ]
          .map((element) => getComputedStyle(element).animationName)
          .filter((name) => name && name !== "none");
        const invisible = [...document.querySelectorAll("main *")].filter((element) => {
          const style = getComputedStyle(element);
          return (
            style.opacity === "0" &&
            style.visibility !== "hidden" &&
            element.getClientRects().length > 0 &&
            !element.closest(".sr-only")
          );
        }).length;
        return { animated: animated.length, invisible };
      });
      equals(`${route} has no motion animations with reduced motion`, motion.animated, 0);
      equals(`${route} keeps content visible with reduced motion`, motion.invisible, 0);
      await auditAxe(reducedPage, `${route} with reduced motion`);
    }
    await reducedContext.close();

    // ---------------------------------------------------------------------
    section("Skip link, focus indicators, drawer focus return, and forms");
    const keyboardContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const keyboardPage = await keyboardContext.newPage();
    keyboardPage.setDefaultTimeout(45_000);
    await waitForRouteReady(keyboardPage, baseUrl, "/");
    await keyboardPage.evaluate(() => window.scrollTo(0, 0));
    await keyboardPage.keyboard.press("Tab");
    const skipFocus = await keyboardPage.evaluate(() => {
      const element = document.activeElement;
      const style = element ? getComputedStyle(element) : null;
      const rect = element?.getBoundingClientRect();
      return {
        text: element?.textContent?.trim(),
        href: element?.getAttribute("href"),
        outlineStyle: style?.outlineStyle,
        outlineWidth: style?.outlineWidth,
        boxShadow: style?.boxShadow,
        width: rect?.width ?? 0,
        height: rect?.height ?? 0,
      };
    });
    equals("first Tab focuses the skip link", skipFocus.text, "Skip to content");
    equals("skip link targets #main", skipFocus.href, "#main");
    check(
      "skip link is visible on focus",
      skipFocus.width > 40 && skipFocus.height >= 20,
      JSON.stringify(skipFocus),
    );
    await keyboardPage.keyboard.press("Enter");
    check(
      "skip link moves focus/scroll to main content",
      await keyboardPage.evaluate(() => {
        const main = document.getElementById("main");
        return location.hash === "#main" || (main?.getBoundingClientRect().top ?? 9999) <= 120;
      }),
    );

    const menuButton = keyboardPage.getByRole("button", { name: "Menu" });
    await menuButton.click();
    await keyboardPage.locator("#mobile-nav").waitFor({ timeout: 10_000 });
    check("mobile drawer opens", await keyboardPage.locator("#mobile-nav").isVisible());
    await keyboardPage.keyboard.press("Escape");
    await keyboardPage.locator("#mobile-nav").waitFor({ state: "detached", timeout: 10_000 });
    check(
      "Escape closes the mobile drawer and returns focus to Menu",
      await keyboardPage.evaluate(
        () => document.activeElement?.getAttribute("aria-controls") === "mobile-nav",
      ),
    );

    // Keyboard focus ring on a regular control (drawer link).
    await menuButton.click();
    await keyboardPage.locator("#mobile-nav").waitFor({ timeout: 10_000 });
    await keyboardPage.locator("#mobile-nav a").first().focus();
    const linkFocus = await keyboardPage.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        boxShadow: style.boxShadow,
      };
    });
    check(
      "focused control has a visible focus indicator",
      (linkFocus.outlineStyle !== "none" && !/^0(px)?$/.test(linkFocus.outlineWidth)) ||
        (linkFocus.boxShadow && linkFocus.boxShadow !== "none"),
      JSON.stringify(linkFocus),
    );
    await keyboardContext.close();

    const loginContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const loginPage = await loginContext.newPage();
    loginPage.setDefaultTimeout(45_000);
    await waitForRouteReady(loginPage, baseUrl, "/login");
    await loginPage.getByLabel("Email").fill("not-an-email");
    await loginPage.getByLabel("Password").fill("short");
    await loginPage.getByRole("button", { name: "Sign in", exact: true }).click();
    const loginErrorVisible = await loginPage
      .locator("#login-error")
      .waitFor({ timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    check("invalid login shows the inline error", loginErrorVisible);
    await loginPage.getByLabel("Email").focus();
    const loginA11y = await loginPage.evaluate(() => {
      const email = document.getElementById("email");
      const error = document.getElementById("login-error");
      const style = email ? getComputedStyle(email) : null;
      return {
        role: error?.getAttribute("role"),
        emailInvalid: email?.getAttribute("aria-invalid"),
        describedBy: email?.getAttribute("aria-describedby"),
        errorId: error?.id,
        outlineStyle: style?.outlineStyle,
        outlineWidth: style?.outlineWidth,
        errorText: error?.textContent?.trim() ?? "",
      };
    });
    equals("login error has role=alert", loginA11y.role, "alert");
    equals("invalid email is aria-invalid", loginA11y.emailInvalid, "true");
    check(
      "email is described by the error message",
      Boolean(loginA11y.describedBy) && loginA11y.describedBy === loginA11y.errorId,
      JSON.stringify(loginA11y),
    );
    check(
      "login email input shows a focus ring",
      loginA11y.outlineStyle !== "none" && loginA11y.outlineWidth !== "0px",
      JSON.stringify(loginA11y),
    );
    check(
      "login error message is readable",
      /valid|email/i.test(loginA11y.errorText),
      loginA11y.errorText,
    );
    await loginContext.close();

    // Keyboard-driven studio option change.
    const studioContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const studioPage = await studioContext.newPage();
    studioPage.setDefaultTimeout(45_000);
    await waitForRouteReady(studioPage, baseUrl, "/products/executive-desk");
    const initialTotal = normalizeText(
      await studioPage.locator("[data-price-total]").textContent(),
    );
    equals("studio starts at the base price", initialTotal, "PKR 120,000");
    const walnutRadio = studioPage.locator('input[name="preview-finish"][value="walnut"]');
    await walnutRadio.focus();
    const radioFocus = await studioPage.evaluate(() => {
      const input = document.activeElement;
      const chip = input?.nextElementSibling;
      const style = chip ? getComputedStyle(chip) : null;
      return {
        checked: input?.checked,
        outlineStyle: style?.outlineStyle,
        outlineWidth: style?.outlineWidth,
      };
    });
    check(
      "keyboard focus on an option chip shows a focus ring",
      radioFocus.outlineStyle !== "none" && radioFocus.outlineWidth !== "0px",
      JSON.stringify(radioFocus),
    );
    await studioPage.keyboard.press("Space");
    await studioPage
      .waitForFunction(
        () => {
          const total = document.querySelector("[data-price-total]");
          return total && (total.textContent ?? "").replace(/\u00a0/g, " ").includes("138,000");
        },
        undefined,
        { timeout: 20_000 },
      )
      .catch(() => undefined);
    const keyboardTotal = normalizeText(
      await studioPage.locator("[data-price-total]").textContent(),
    );
    equals("keyboard selection re-prices the studio", keyboardTotal, "PKR 138,000");
    check("keyboard-selected option is checked", await walnutRadio.isChecked());
    await studioContext.close();

    // ---------------------------------------------------------------------
    section("Warm homepage LCP and lazy loading");
    const perfContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const perfPage = await perfContext.newPage();
    perfPage.setDefaultTimeout(60_000);
    await perfPage.addInitScript(() => {
      window.__fgLcp = [];
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            window.__fgLcp.push({
              startTime: entry.startTime,
              size: entry.size ?? 0,
              tag: entry.element?.tagName ?? "",
              url: entry.url ?? "",
            });
          }
        }).observe({ type: "largest-contentful-paint", buffered: true });
      } catch {
        // Unsupported browsers leave the array empty.
      }
    });
    // First navigation warms the Next.js dev server and API cache.
    await perfPage.goto(`${baseUrl}/`, { waitUntil: "networkidle", timeout: 60_000 });
    await perfPage.waitForTimeout(400);
    await perfPage.reload({ waitUntil: "networkidle", timeout: 60_000 });
    await perfPage.waitForTimeout(700);
    const lcp = await perfPage.evaluate(() => {
      const entries = window.__fgLcp ?? [];
      return entries.at(-1) ?? null;
    });
    check(
      "warm homepage reports an LCP entry",
      lcp !== null && lcp.startTime > 0,
      JSON.stringify(lcp),
    );
    console.log(
      `  info warm homepage LCP: ${lcp ? lcp.startTime.toFixed(0) : "n/a"} ms (${lcp?.tag ?? "?"} ${lcp?.url ?? ""})`,
    );
    check(
      "warm homepage LCP <= 2500 ms (NFR-PERF-01)",
      lcp !== null && lcp.startTime <= 2500,
      `${lcp?.startTime?.toFixed?.(0) ?? "n/a"} ms`,
    );
    check(
      "homepage does not render the 3D canvas",
      (await perfPage.locator('canvas[role="img"]').count()) === 0,
    );

    // Homepage network must not fetch any 3D model or call the agent.
    const homeRequests = [];
    perfPage.on("request", (request) => homeRequests.push(request.url()));
    await perfPage.reload({ waitUntil: "networkidle", timeout: 60_000 });
    await perfPage.waitForTimeout(800);
    check(
      "homepage never requests a 3D model",
      !homeRequests.some((url) => /\.glb(?:\?|$)/i.test(url) || url.includes("/models/")),
      homeRequests.filter((url) => /\.glb|\/models\//.test(url)).join(", "),
    );
    check(
      "homepage never calls the agent API",
      !homeRequests.some((url) => url.includes("/api/v1/agent")),
    );
    const homeJs = await perfPage.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((entry) => entry.initiatorType === "script")
        .reduce((sum, entry) => sum + (entry.transferSize || 0), 0),
    );
    console.log(`  info homepage script transfer: ${(homeJs / 1024).toFixed(1)} KiB`);
    await perfContext.close();

    // 3D model loads only when the preview nears the viewport.
    const lazyContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const lazyPage = await lazyContext.newPage();
    lazyPage.setDefaultTimeout(60_000);
    const lazyRequests = [];
    lazyPage.on("request", (request) => lazyRequests.push(request.url()));
    await lazyPage.goto(`${baseUrl}/products/executive-desk`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await lazyPage.locator('[data-price-status="valid"]').waitFor({ timeout: 45_000 });
    await lazyPage.locator("[data-agent-panel]").waitFor({ timeout: 30_000 });
    await lazyPage.waitForTimeout(900);
    check(
      "3D model is not requested before the preview approaches the viewport",
      !lazyRequests.some((url) => /\.glb(?:\?|$)/i.test(url)),
      lazyRequests.filter((url) => /\.glb(?:\?|$)/i.test(url)).join(", "),
    );
    await lazyPage.locator("#preview").scrollIntoViewIfNeeded();
    await lazyPage.locator('[data-viewer-phase="ready"]').waitFor({ timeout: 45_000 });
    await lazyPage.waitForTimeout(500);
    check(
      "3D model is requested once the preview is scrolled into view",
      lazyRequests.some((url) => /\.glb(?:\?|$)/i.test(url)),
    );
    const canvasInfo = await lazyPage.evaluate(() => {
      const canvas = document.querySelector('canvas[role="img"]');
      return {
        exists: Boolean(canvas),
        label: canvas?.getAttribute("aria-label") ?? "",
        frameloop: document.querySelector("[data-frameloop]")?.getAttribute("data-frameloop"),
      };
    });
    check(
      "3D canvas exposes role=img with an accessible label",
      canvasInfo.exists && canvasInfo.label.length > 10,
      JSON.stringify(canvasInfo),
    );
    equals("3D canvas renders on demand", canvasInfo.frameloop, "demand");
    await lazyContext.close();

    // Non-3D controls stay usable while the 3D model is still loading (NFR-PERF-02).
    const slowContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const slowPage = await slowContext.newPage();
    slowPage.setDefaultTimeout(60_000);
    await slowPage.route("**/*.glb", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.continue();
    });
    await slowPage.goto(`${baseUrl}/products/executive-desk`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await slowPage.locator('[data-price-status="valid"]').waitFor({ timeout: 45_000 });
    await slowPage.locator("#preview").scrollIntoViewIfNeeded();
    await slowPage.locator('[data-viewer-phase="loading"]').waitFor({ timeout: 20_000 });
    await slowPage.locator('input[name="preview-finish"][value="walnut"]').click({ force: true });
    await slowPage
      .waitForFunction(
        () => (document.querySelector("[data-price-total]")?.textContent ?? "").includes("138,000"),
        undefined,
        { timeout: 20_000 },
      )
      .catch(() => undefined);
    equals(
      "options and server pricing work while the 3D model is still loading",
      normalizeText(await slowPage.locator("[data-price-total]").textContent()),
      "PKR 138,000",
    );
    await slowContext.close();

    // Failed 3D model falls back to the 2D image and manual controls (SRS 14.4).
    const blockedContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const blockedPage = await blockedContext.newPage();
    blockedPage.setDefaultTimeout(60_000);
    const pageErrors = [];
    blockedPage.on("pageerror", (error) => pageErrors.push(error.message));
    await blockedPage.route("**/*.glb", (route) => route.abort());
    await blockedPage.goto(`${baseUrl}/products/executive-desk`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await blockedPage.locator('[data-price-status="valid"]').waitFor({ timeout: 45_000 });
    await blockedPage.locator("#preview").scrollIntoViewIfNeeded();
    const fallbackReady = await blockedPage
      .locator('[data-viewer-phase="error"]')
      .waitFor({ timeout: 30_000 })
      .then(() => true)
      .catch(() => false);
    check("failed 3D load reaches the error/fallback state", fallbackReady);
    const fallbackInfo = await blockedPage.evaluate(() => ({
      text: document.body.innerText,
      fallbackAlt: [...document.querySelectorAll("img")].some(
        (image) => image.alt === "Executive Desk",
      ),
    }));
    check(
      "failed 3D load shows the 2D fallback image and explanation",
      fallbackInfo.fallbackAlt && /could not load|product image/i.test(fallbackInfo.text),
    );
    await blockedPage
      .locator('input[name="preview-finish"][value="walnut"]')
      .click({ force: true });
    await blockedPage
      .waitForFunction(
        () => (document.querySelector("[data-price-total]")?.textContent ?? "").includes("138,000"),
        undefined,
        { timeout: 20_000 },
      )
      .catch(() => undefined);
    equals(
      "manual configurator keeps pricing when 3D fails",
      normalizeText(await blockedPage.locator("[data-price-total]").textContent()),
      "PKR 138,000",
    );
    check(
      "failed 3D load causes no uncaught page error",
      pageErrors.length === 0,
      pageErrors.join(" | "),
    );
    await blockedContext.close();
  } finally {
    await browser.close();
  }
}

try {
  await main();
} catch (error) {
  console.error("verify-a11y crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
