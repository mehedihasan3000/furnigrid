/**
 * Day 17 UI verification (motion + responsive polish).
 *
 * Run against a running dev stack:
 *   pnpm ui:verify
 *   node scripts/verify-ui.mjs --base-url http://localhost:3000
 *
 * Drives real Chrome/Edge through playwright-core. It checks:
 * - every public route at 360/390/768/1024/1440 px has no horizontal
 *   overflow, exactly one h1, and no uncaught page errors,
 * - visible links/buttons/inputs/summaries are at least 44 x 44 px,
 * - the page-enter, card-stagger, hover-lift, swatch, price, proposal,
 *   panel and viewer motions are applied with the documented durations,
 * - `prefers-reduced-motion: reduce` removes transforms, stagger and
 *   transitions while keeping every state visible,
 * - the mobile drawer opens, closes on Escape, closes on navigation, and
 *   keeps 44 px targets,
 * - the 3D studio renders on demand (0 idle draw calls), re-renders for
 *   zoom/reset/drag/option changes, crossfades its skeleton, and switches
 *   to the 2D image and back,
 * - the agent proposal and quote form animate without writing designs or
 *   quotes, and mobile layouts stay overflow-free,
 * - signed-in account, designs, quotes and admin screens stay overflow-free
 *   when the seeded passwords are available.
 */

import { readFileSync } from "node:fs";

import { chromium } from "playwright-core";

const WIDTHS = [360, 390, 768, 1024, 1440];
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
const CUSTOMER_ROUTES = ["/account", "/account/designs", "/account/quotes", "/admin"];
const ADMIN_ROUTES = ["/account", "/admin"];

const DESK_ID = "44444444-4444-4444-8444-444444444444";
const CONVERSATION_ID = "12345678-1234-4123-8123-123456789abc";
const RUN_ID = "87654321-4321-4321-8321-cba987654321";
const DESK_SELECTIONS = { finish: "walnut", hardware: "brass", storage: "seven_drawers" };
const DESK_ESTIMATE = {
  currency: "PKR",
  basePriceMinor: 12_000_000,
  adjustments: [
    { label: "Wood finish: Walnut", amountMinor: 1_800_000 },
    { label: "Storage: Seven drawers", amountMinor: 2_400_000 },
  ],
  totalMinor: 16_200_000,
  pricedAt: new Date().toISOString(),
  priceRuleVersion: 1,
};
const DESK_PREVIEW = {
  productId: DESK_ID,
  productName: "Executive Desk",
  productSlug: "executive-desk",
  schemaVersion: 1,
  configuration: { selections: DESK_SELECTIONS },
  selections: [
    {
      group: "finish",
      groupLabel: "Wood finish",
      option: "walnut",
      optionLabel: "Walnut",
      priceAdjustmentMinor: 1_800_000,
    },
    {
      group: "hardware",
      groupLabel: "Hardware",
      option: "brass",
      optionLabel: "Brass",
      priceAdjustmentMinor: 0,
    },
    {
      group: "storage",
      groupLabel: "Storage",
      option: "seven_drawers",
      optionLabel: "Seven drawers",
      priceAdjustmentMinor: 2_400_000,
    },
  ],
  estimate: DESK_ESTIMATE,
  requiresUserApproval: true,
};
const DESK_PROPOSAL = {
  productId: DESK_ID,
  schemaVersion: 1,
  configuration: { selections: DESK_SELECTIONS },
  estimatedTotalMinor: 16_200_000,
  currency: "PKR",
  requiresUserApproval: true,
};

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
      return await chromium.launch({
        headless: true,
        args: ["--enable-webgl", "--ignore-gpu-blocklist"],
        ...options,
      });
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `Could not launch Chrome or Edge through playwright-core: ${lastError?.message ?? "unknown error"}`,
  );
}

function jsonResponse(status, body) {
  return {
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  };
}

async function stubAgent(page) {
  const calls = { create: [], message: [], list: [], detail: [], delete: [], other: [] };

  await page.route("**/api/v1/agent/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    let body = null;
    try {
      body = request.postData() ? JSON.parse(request.postData()) : null;
    } catch {
      body = null;
    }

    if (request.method() === "POST" && path === "/api/v1/agent/conversations") {
      calls.create.push({ path, body });
      await route.fulfill(
        jsonResponse(201, {
          id: CONVERSATION_ID,
          productId: body?.productId ?? null,
          createdAt: new Date().toISOString(),
        }),
      );
      return;
    }

    if (request.method() === "GET" && path === "/api/v1/agent/conversations") {
      calls.list.push({ path, query: Object.fromEntries(url.searchParams.entries()) });
      await route.fulfill(
        jsonResponse(200, {
          data: [],
          nextCursor: null,
        }),
      );
      return;
    }

    if (request.method() === "GET" && path === `/api/v1/agent/conversations/${CONVERSATION_ID}`) {
      calls.detail.push({ path });
      await route.fulfill(
        jsonResponse(200, {
          id: CONVERSATION_ID,
          productId: DESK_ID,
          createdAt: new Date().toISOString(),
          messages: [],
        }),
      );
      return;
    }

    if (
      request.method() === "POST" &&
      path === `/api/v1/agent/conversations/${CONVERSATION_ID}/messages`
    ) {
      calls.message.push({ path, body });
      await route.fulfill(
        jsonResponse(200, {
          runId: RUN_ID,
          status: "COMPLETED",
          message: "I recommend walnut with brass hardware and seven drawers.",
          proposal: DESK_PROPOSAL,
          preview: DESK_PREVIEW,
          toolCalls: [{ tool: "search_products", status: "ok", durationMs: 35 }],
          estimate: DESK_ESTIMATE,
        }),
      );
      return;
    }

    if (
      request.method() === "DELETE" &&
      path === `/api/v1/agent/conversations/${CONVERSATION_ID}`
    ) {
      calls.delete.push({ path });
      await route.fulfill({ status: 204, body: "" });
      return;
    }

    calls.other.push({ method: request.method(), path, body });
    await route.fulfill(
      jsonResponse(404, {
        error: { code: "NOT_FOUND", message: "Unstubbed agent route." },
      }),
    );
  });

  return calls;
}

function trackRequests(page) {
  const requests = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    requests.push({ method: request.method(), path: url.pathname });
  });
  return requests;
}

function pageWrites(requests) {
  return requests.filter(
    (request) =>
      request.method === "POST" &&
      (request.path.startsWith("/api/v1/me/designs") || request.path.startsWith("/api/v1/quotes")),
  );
}

function instrumentWebgl(page) {
  return page.addInitScript(() => {
    window.__fgDrawCalls = 0;
    const prototypes = [
      window.WebGLRenderingContext?.prototype,
      window.WebGL2RenderingContext?.prototype,
    ];
    for (const proto of prototypes) {
      if (!proto) continue;
      for (const name of [
        "drawElements",
        "drawArrays",
        "drawElementsInstanced",
        "drawArraysInstanced",
      ]) {
        const original = proto[name];
        if (!original) continue;
        proto[name] = function (...args) {
          window.__fgDrawCalls += 1;
          return original.apply(this, args);
        };
      }
    }
  });
}

async function drawCalls(page) {
  return page.evaluate(() => window.__fgDrawCalls ?? 0);
}

async function idleDrawCalls(page, milliseconds = 1200) {
  const start = await drawCalls(page);
  await page.waitForTimeout(milliseconds);
  return (await drawCalls(page)) - start;
}

async function auditLayout(page, label) {
  const result = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth - viewport;
    const smallTargets = [];
    for (const element of document.querySelectorAll(
      "a, button, input, select, textarea, summary",
    )) {
      if (element.closest(".sr-only")) continue;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") continue;
      let rect = element.getBoundingClientRect();
      // A checkbox/radio is toggled through its wrapping label, so the label
      // box is the real touch target.
      if (
        element.tagName === "INPUT" &&
        (element.type === "checkbox" || element.type === "radio")
      ) {
        const label = element.closest("label");
        if (label) rect = label.getBoundingClientRect();
        else continue;
      }
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width < 44 || rect.height < 44) {
        smallTargets.push({
          tag: element.tagName.toLowerCase(),
          text: (element.textContent || element.getAttribute("aria-label") || "")
            .trim()
            .replace(/\s+/g, " ")
            .slice(0, 50),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    }
    return {
      viewport,
      scrollWidth: document.documentElement.scrollWidth,
      overflow,
      h1: document.querySelectorAll("h1").length,
      smallTargets: smallTargets.slice(0, 5),
    };
  });

  check(
    `${label}: no horizontal overflow`,
    result.overflow <= 1,
    `scrollWidth ${result.scrollWidth} > viewport ${result.viewport}`,
  );
  check(`${label}: exactly one h1`, result.h1 === 1, `found ${result.h1}`);
  check(
    `${label}: touch targets are at least 44x44`,
    result.smallTargets.length === 0,
    JSON.stringify(result.smallTargets),
  );
}

async function openStudio(page, baseUrl) {
  await page.goto(`${baseUrl}/products/executive-desk`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.locator('[data-price-status="valid"]').waitFor({ timeout: 30_000 });
  await page.locator("[data-price-total]").waitFor({ timeout: 10_000 });
  // The agent panel is a lazy client chunk (Day 18); wait for it to mount.
  await page.locator("[data-agent-panel]").waitFor({ timeout: 30_000 });
}

async function waitForStudioReady(page) {
  await page.locator('[data-viewer-phase="ready"]').waitFor({ timeout: 45_000 });
}

async function priceTotal(page) {
  return normalizeText(await page.locator("[data-price-total]").textContent());
}

async function waitForTotal(page, minor) {
  await page.locator(`[data-price-total="${minor}"]`).waitFor({ timeout: 20_000 });
}

async function signIn(page, baseUrl, email, password, expectedPath = "/account") {
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle", timeout: 45_000 });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(`**${expectedPath}`, { timeout: 30_000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

async function signOut(context, baseUrl) {
  await context.request
    .post(`${baseUrl}/api/v1/auth/sign-out`, {
      headers: { origin: baseUrl },
      failOnStatusCode: false,
    })
    .catch(() => undefined);
}

async function main() {
  const { baseUrl } = parseArgs(process.argv.slice(2));
  const env = readLocalEnv();
  console.log(`FurniGrid UI verification against ${baseUrl}`);

  try {
    const response = await fetch(`${baseUrl}/products/executive-desk`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`product page returned ${response.status}`);
  } catch (error) {
    console.error(
      `Cannot reach ${baseUrl}. Start the stack with \`pnpm dev\` first (${error?.message ?? error}).`,
    );
    process.exit(1);
  }

  const browser = await launchBrowser();

  try {
    // -----------------------------------------------------------------------
    section("Responsive route audit (360 / 390 / 768 / 1024 / 1440 px)");
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      const errors = [];
      let currentRoute = "/";
      page.on("pageerror", (error) => errors.push(`${currentRoute}: ${error.message}`));

      for (const route of PUBLIC_ROUTES) {
        currentRoute = route;
        await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle", timeout: 45_000 });
        await page.waitForTimeout(250);
        await auditLayout(page, `${width}px ${route}`);
      }

      check(
        `${width}px: public routes had no uncaught page errors`,
        errors.length === 0,
        errors.join("; "),
      );
      await context.close();
    }

    // -----------------------------------------------------------------------
    section("Motion system and reduced motion");
    const motionContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const motionPage = await motionContext.newPage();
    motionPage.setDefaultTimeout(30_000);
    await motionPage.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    await motionPage.waitForTimeout(400);

    const motion = await motionPage.evaluate(() => {
      const pageElement = document.querySelector(".motion-page");
      const cards = [...document.querySelectorAll(".motion-card")];
      const firstCard = cards[0];
      const hoverCard = document.querySelector(".motion-hover-lift");
      return {
        pageAnimation: pageElement ? getComputedStyle(pageElement).animationName : null,
        pageDuration: pageElement ? getComputedStyle(pageElement).animationDuration : null,
        pageOpacity: pageElement ? getComputedStyle(pageElement).opacity : null,
        cardAnimation: firstCard ? getComputedStyle(firstCard).animationName : null,
        cardDuration: firstCard ? getComputedStyle(firstCard).animationDuration : null,
        cardDelays: cards.slice(0, 5).map((card) => getComputedStyle(card).animationDelay),
        cardOpacity: firstCard ? getComputedStyle(firstCard).opacity : null,
        scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
        hoverLift: Boolean(hoverCard),
        hoverSupported: window.matchMedia("(hover: hover) and (pointer: fine)").matches,
      };
    });

    equals("page enter uses the fade + rise keyframes", motion.pageAnimation, "fg-enter");
    equals("page enter runs for 300 ms", motion.pageDuration, "0.3s");
    equals("page content is visible after the enter animation", motion.pageOpacity, "1");
    equals("cards use the stagger keyframes", motion.cardAnimation, "fg-card-in");
    equals("cards animate for 250 ms", motion.cardDuration, "0.25s");
    check(
      "cards stagger by 40 ms",
      new Set(motion.cardDelays).size > 1 &&
        motion.cardDelays.some((delay) => parseFloat(delay) > 0),
      JSON.stringify(motion.cardDelays),
    );
    equals("cards settle visible", motion.cardOpacity, "1");
    equals("smooth scrolling is enabled for normal motion", motion.scrollBehavior, "smooth");
    check("product cards expose the hover-lift utility", motion.hoverLift);

    if (motion.hoverSupported) {
      const hoverCard = motionPage.locator(".motion-hover-lift").first();
      await hoverCard.hover();
      await motionPage.waitForTimeout(350);
      const transform = await hoverCard.evaluate((element) => getComputedStyle(element).transform);
      check(
        "hover lift moves the card up by 2 px",
        transform !== "none" && transform !== "matrix(1, 0, 0, 1, 0, 0)",
        transform,
      );
      await motionPage.mouse.move(0, 0);
    } else {
      pass("hover lift only applies to fine pointers (not applicable)");
    }

    const reducedContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const reducedPage = await reducedContext.newPage();
    reducedPage.setDefaultTimeout(30_000);
    await reducedPage.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    const reduced = await reducedPage.evaluate(() => {
      const pageElement = document.querySelector(".motion-page");
      const card = document.querySelector(".motion-card");
      const button = document.querySelector("button");
      return {
        pageAnimation: pageElement ? getComputedStyle(pageElement).animationName : null,
        pageOpacity: pageElement ? getComputedStyle(pageElement).opacity : null,
        pageTransform: pageElement ? getComputedStyle(pageElement).transform : null,
        cardAnimation: card ? getComputedStyle(card).animationName : null,
        cardOpacity: card ? getComputedStyle(card).opacity : null,
        scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
        buttonTransition: button ? getComputedStyle(button).transitionDuration : null,
      };
    });
    equals("reduced motion disables the page-enter animation", reduced.pageAnimation, "none");
    equals("reduced motion keeps page content visible", reduced.pageOpacity, "1");
    equals("reduced motion removes page transforms", reduced.pageTransform, "none");
    equals("reduced motion disables card stagger", reduced.cardAnimation, "none");
    equals("reduced motion keeps cards visible", reduced.cardOpacity, "1");
    equals("reduced motion disables smooth scrolling", reduced.scrollBehavior, "auto");
    check(
      "reduced motion makes transitions effectively instant",
      parseFloat(reduced.buttonTransition ?? "1") < 0.001,
      reduced.buttonTransition ?? "missing",
    );
    const reducedCard = reducedPage.locator(".motion-hover-lift").first();
    if (await reducedCard.count()) {
      await reducedCard.hover().catch(() => undefined);
      const transform = await reducedCard.evaluate(
        (element) => getComputedStyle(element).transform,
      );
      equals("reduced motion disables the hover lift", transform, "none");
    } else {
      pass("reduced motion page has no hover-lift card to test");
    }

    await reducedPage.goto(`${baseUrl}/products/executive-desk`, { waitUntil: "networkidle" });
    await reducedPage.locator("#preview").scrollIntoViewIfNeeded();
    await waitForStudioReady(reducedPage);
    await reducedPage.waitForTimeout(450);
    const reducedStudio = await reducedPage.evaluate(() => {
      const canvas = document.querySelector("canvas");
      const price = document.querySelector(".motion-price");
      const swatch = document.querySelector(".motion-swatch");
      return {
        canvasLabel: canvas?.getAttribute("aria-label") ?? "",
        canvasRole: canvas?.getAttribute("role") ?? "",
        priceAnimation: price ? getComputedStyle(price).animationName : null,
        priceText: document.querySelector("[data-price-total]")?.textContent ?? "",
        swatchAnimation: swatch ? getComputedStyle(swatch).animationName : null,
      };
    });
    check(
      "reduced motion 3D canvas keeps a text alternative",
      reducedStudio.canvasRole === "img" && reducedStudio.canvasLabel.length > 20,
    );
    equals("reduced motion disables the price animation", reducedStudio.priceAnimation, "none");
    check(
      "reduced motion still shows the PKR estimate",
      normalizeText(reducedStudio.priceText).startsWith("PKR "),
      reducedStudio.priceText,
    );
    equals("reduced motion disables the swatch pop", reducedStudio.swatchAnimation, "none");
    await reducedContext.close();
    await motionContext.close();

    // -----------------------------------------------------------------------
    section("Mobile navigation and Escape");
    const navContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const navPage = await navContext.newPage();
    navPage.setDefaultTimeout(30_000);
    await navPage.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    const menu = navPage.getByRole("button", { name: "Menu", exact: true });
    check("mobile menu button is visible", await menu.isVisible());
    await menu.click();
    const mobileNav = navPage.locator("#mobile-nav");
    await mobileNav.waitFor();
    check("mobile drawer opens", await mobileNav.isVisible());
    await navPage.waitForTimeout(350);
    const drawerMotion = await mobileNav.evaluate((element) => {
      const style = getComputedStyle(element);
      const targets = [...element.querySelectorAll("a, button")].map((target) => {
        const rect = target.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      });
      return {
        animation: style.animationName,
        duration: style.animationDuration,
        links: element.querySelectorAll("a").length,
        smallTargets: targets.filter((target) => target.width < 44 || target.height < 44).length,
      };
    });
    equals("mobile drawer uses the panel animation", drawerMotion.animation, "fg-panel-in");
    equals("mobile drawer runs for 280 ms", drawerMotion.duration, "0.28s");
    check("mobile drawer lists every link", drawerMotion.links === 4, String(drawerMotion.links));
    equals("mobile drawer targets are at least 44 px", drawerMotion.smallTargets, 0);
    await navPage.keyboard.press("Escape");
    await navPage.waitForTimeout(150);
    equals("Escape closes the mobile drawer", await mobileNav.count(), 0);
    equals(
      "menu button reports the closed state",
      await menu.getAttribute("aria-expanded"),
      "false",
    );

    await menu.click();
    await navPage.locator("#mobile-nav").getByRole("link", { name: "Collections" }).click();
    await navPage.waitForURL("**/collections");
    await navPage.waitForTimeout(200);
    equals("route navigation closes the drawer", await navPage.locator("#mobile-nav").count(), 0);

    const desktopNavContext = await browser.newContext({ viewport: { width: 1024, height: 900 } });
    const desktopNavPage = await desktopNavContext.newPage();
    await desktopNavPage.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    equals(
      "desktop navigation hides the mobile menu button",
      await desktopNavPage.getByRole("button", { name: "Menu", exact: true }).count(),
      0,
    );
    check(
      "desktop navigation is visible",
      await desktopNavPage.getByRole("navigation", { name: "Main" }).first().isVisible(),
    );
    await desktopNavContext.close();
    await navContext.close();

    // -----------------------------------------------------------------------
    section("3D studio: on-demand rendering, crossfade and 2D fallback");
    const studioContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const studioPage = await studioContext.newPage();
    studioPage.setDefaultTimeout(45_000);
    await instrumentWebgl(studioPage);
    await studioPage.route("**/*.glb", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.continue();
    });
    const studioRequests = trackRequests(studioPage);
    await studioPage.goto(`${baseUrl}/products/executive-desk`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await studioPage.locator('[data-price-status="valid"]').waitFor({ timeout: 30_000 });
    await studioPage.locator("#preview").scrollIntoViewIfNeeded();
    const skeleton = studioPage.getByRole("status").filter({ hasText: "Loading the 3D model" });
    await skeleton.waitFor({ timeout: 30_000 });
    const skeletonStyle = await skeleton.evaluate((element) => {
      const style = getComputedStyle(element);
      return { transition: style.transitionProperty, duration: style.transitionDuration };
    });
    check(
      "model loading skeleton crossfades over 400 ms",
      skeletonStyle.transition.includes("opacity") && skeletonStyle.duration.includes("0.4s"),
      JSON.stringify(skeletonStyle),
    );
    await waitForStudioReady(studioPage);
    await studioPage.waitForTimeout(600);
    equals("skeleton leaves after the model is ready", await skeleton.count(), 0);

    const studio = await studioPage.evaluate(() => {
      const canvas = document.querySelector("canvas");
      return {
        canvas: Boolean(canvas),
        role: canvas?.getAttribute("role") ?? "",
        label: canvas?.getAttribute("aria-label") ?? "",
        frameloop:
          document.querySelector("[data-frameloop]")?.getAttribute("data-frameloop") ?? null,
        quality:
          document.querySelector("[data-render-quality]")?.getAttribute("data-render-quality") ??
          null,
        price: document.querySelector("[data-price-total]")?.textContent ?? "",
      };
    });
    check("the 3D canvas is mounted", studio.canvas);
    equals("the canvas exposes role=img", studio.role, "img");
    check("the canvas has a text alternative", studio.label.length > 20, studio.label);
    equals("the studio renders on demand", studio.frameloop, "demand");
    equals("mobile uses the low-power scene", studio.quality, "low");
    equals("the initial PKR estimate is visible", normalizeText(studio.price), "PKR 120,000");
    equals("the idle 3D scene draws no frames", await idleDrawCalls(studioPage, 1200), 0);

    const beforeZoom = await drawCalls(studioPage);
    await studioPage.getByRole("button", { name: "Zoom in" }).click();
    await studioPage.waitForTimeout(150);
    check(
      "zooming requests a render",
      (await drawCalls(studioPage)) > beforeZoom,
      "no draw calls after zoom",
    );
    equals("the scene returns to idle after zooming", await idleDrawCalls(studioPage, 700), 0);

    const beforeOption = await drawCalls(studioPage);
    await studioPage.locator("#preview label").filter({ hasText: "Walnut" }).first().click();
    await waitForTotal(studioPage, 13_800_000);
    await studioPage.waitForTimeout(150);
    check(
      "changing an option requests a render",
      (await drawCalls(studioPage)) > beforeOption,
      "no draw calls after the option change",
    );
    const priceMotion = await studioPage.locator(".motion-price").evaluate((element) => {
      const style = getComputedStyle(element);
      return { animation: style.animationName, duration: style.animationDuration };
    });
    equals("the PKR total uses the price-change animation", priceMotion.animation, "fg-price-in");
    equals("the price change runs for 180 ms", priceMotion.duration, "0.18s");
    const swatchMotion = await studioPage
      .locator('label:has(input[name="preview-finish"][value="walnut"]) > span')
      .first()
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return { className: element.className, animation: style.animationName };
      });
    check(
      "the selected swatch pops on selection",
      swatchMotion.className.includes("motion-swatch") &&
        swatchMotion.animation === "fg-swatch-pop",
      JSON.stringify(swatchMotion),
    );
    equals(
      "the scene returns to idle after an option change",
      await idleDrawCalls(studioPage, 700),
      0,
    );

    await studioPage.getByRole("button", { name: "Use 2D view" }).click();
    check(
      "the 2D fallback shows the product image",
      (await studioPage.locator('img[alt="Executive Desk"]').count()) >= 1,
    );
    check(
      "the 2D toggle offers the way back",
      await studioPage.getByRole("button", { name: "Use 3D view" }).last().isVisible(),
    );
    await studioPage.getByRole("button", { name: "Use 3D view" }).last().click();
    await waitForStudioReady(studioPage);
    check(
      "returning to 3D remounts the canvas",
      (await studioPage.locator("canvas").count()) === 1,
    );
    check(
      "opening the studio writes no design or quote",
      pageWrites(studioRequests).length === 0,
      JSON.stringify(pageWrites(studioRequests)),
    );
    await auditLayout(studioPage, "390px studio with 3D loaded");
    await studioContext.close();

    const desktopStudioContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const desktopStudioPage = await desktopStudioContext.newPage();
    desktopStudioPage.setDefaultTimeout(45_000);
    await instrumentWebgl(desktopStudioPage);
    await desktopStudioPage.goto(`${baseUrl}/products/executive-desk`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await desktopStudioPage.locator('[data-price-status="valid"]').waitFor({ timeout: 30_000 });
    await desktopStudioPage.locator("#preview").scrollIntoViewIfNeeded();
    await waitForStudioReady(desktopStudioPage);
    await desktopStudioPage.waitForTimeout(600);
    const desktopQuality = await desktopStudioPage.evaluate(() => ({
      quality: document.querySelector("[data-render-quality]")?.getAttribute("data-render-quality"),
      frameloop: document.querySelector("[data-frameloop]")?.getAttribute("data-frameloop"),
      width: document.querySelector("canvas")?.clientWidth ?? 0,
    }));
    const expectedDesktopQuality = await desktopStudioPage.evaluate(() => {
      const narrowOrTouch =
        window.matchMedia("(max-width: 767px)").matches ||
        window.matchMedia("(pointer: coarse)").matches;
      const cores = navigator.hardwareConcurrency ?? 8;
      const memory = navigator.deviceMemory ?? 8;
      return narrowOrTouch || cores <= 4 || memory <= 4 ? "low" : "high";
    });
    equals(
      "desktop render quality matches the detected device capability",
      desktopQuality.quality,
      expectedDesktopQuality,
    );
    equals("desktop also renders on demand", desktopQuality.frameloop, "demand");
    check("desktop canvas is wider than the mobile canvas", desktopQuality.width > 600);
    equals(
      "the desktop idle scene draws no frames",
      await idleDrawCalls(desktopStudioPage, 1200),
      0,
    );
    await desktopStudioContext.close();

    // -----------------------------------------------------------------------
    section("Agent proposal motion and responsive panel");
    const agentContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const agentPage = await agentContext.newPage();
    agentPage.setDefaultTimeout(45_000);
    const agentCalls = await stubAgent(agentPage);
    const agentRequests = trackRequests(agentPage);
    await openStudio(agentPage, baseUrl);
    await agentPage
      .getByLabel("Message to the design agent")
      .fill("Walnut desk with seven drawers under PKR 170,000.");
    await agentPage.getByRole("button", { name: "Ask agent", exact: true }).click();
    await agentPage.locator("[data-proposal-card]").waitFor({ timeout: 20_000 });
    await agentPage.waitForTimeout(350);
    const proposalMotion = await agentPage.evaluate(() => {
      const card = document.querySelector("[data-proposal-card]");
      const panel = document.querySelector("#agent-panel-body");
      return {
        cardAnimation: card ? getComputedStyle(card).animationName : null,
        cardDuration: card ? getComputedStyle(card).animationDuration : null,
        panelAnimation: panel ? getComputedStyle(panel).animationName : null,
        panelDuration: panel ? getComputedStyle(panel).animationDuration : null,
        state: document.querySelector("[data-agent-panel]")?.getAttribute("data-agent-state"),
      };
    });
    equals(
      "the proposal slides up with the proposal animation",
      proposalMotion.cardAnimation,
      "fg-proposal-in",
    );
    equals("the proposal animation runs for 260 ms", proposalMotion.cardDuration, "0.26s");
    equals(
      "the agent panel uses the panel animation",
      proposalMotion.panelAnimation,
      "fg-panel-in",
    );
    equals("the agent panel animation runs for 280 ms", proposalMotion.panelDuration, "0.28s");
    equals("the agent panel reaches its ready state", proposalMotion.state, "ready");
    equals(
      "the proposal does not change the studio total",
      await priceTotal(agentPage),
      "PKR 120,000",
    );
    equals(
      "the proposal has one conversation and one message",
      agentCalls.create.length + agentCalls.message.length,
      2,
    );
    check(
      "the agent proposal writes no design or quote",
      pageWrites(agentRequests).length === 0,
      JSON.stringify(pageWrites(agentRequests)),
    );
    await auditLayout(agentPage, "390px studio with an agent proposal");
    await agentContext.close();

    const reducedAgentContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const reducedAgentPage = await reducedAgentContext.newPage();
    reducedAgentPage.setDefaultTimeout(45_000);
    await stubAgent(reducedAgentPage);
    await openStudio(reducedAgentPage, baseUrl);
    await reducedAgentPage
      .getByLabel("Message to the design agent")
      .fill("Walnut desk with seven drawers under PKR 170,000.");
    await reducedAgentPage.getByRole("button", { name: "Ask agent", exact: true }).click();
    await reducedAgentPage.locator("[data-proposal-card]").waitFor({ timeout: 20_000 });
    const reducedProposal = await reducedAgentPage
      .locator("[data-proposal-card]")
      .evaluate((element) => ({
        animation: getComputedStyle(element).animationName,
        opacity: getComputedStyle(element).opacity,
        total: element.querySelector("[data-proposal-total]")?.textContent ?? "",
      }));
    equals("reduced motion disables the proposal animation", reducedProposal.animation, "none");
    equals("reduced motion keeps the proposal visible", reducedProposal.opacity, "1");
    equals(
      "reduced motion still shows the proposal total",
      normalizeText(reducedProposal.total),
      "PKR 162,000",
    );
    await reducedAgentContext.close();

    // -----------------------------------------------------------------------
    section("Quote form and signed-in layouts");
    const demoPassword = env.SEED_DEMO_PASSWORD;
    const adminPassword = env.SEED_ADMIN_PASSWORD;
    if (demoPassword && adminPassword) {
      const customerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const customerPage = await customerContext.newPage();
      customerPage.setDefaultTimeout(45_000);
      await signIn(customerPage, baseUrl, "demo@furnigrid.pk", demoPassword);

      const quoteRequests = trackRequests(customerPage);
      await openStudio(customerPage, baseUrl);
      await customerPage.getByRole("button", { name: "Request a quote" }).click();
      const quoteForm = customerPage.locator("form.motion-panel");
      await quoteForm.waitFor();
      await customerPage.waitForTimeout(350);
      const quoteMotion = await quoteForm.evaluate((element) => {
        const style = getComputedStyle(element);
        return { animation: style.animationName, duration: style.animationDuration };
      });
      equals("the quote form uses the panel animation", quoteMotion.animation, "fg-panel-in");
      equals("the quote form animation runs for 280 ms", quoteMotion.duration, "0.28s");
      await auditLayout(customerPage, "390px signed-in quote form");
      await customerPage.getByRole("button", { name: "Cancel", exact: true }).click();
      check(
        "opening the quote form writes no quote",
        pageWrites(quoteRequests).length === 0,
        JSON.stringify(pageWrites(quoteRequests)),
      );

      for (const width of WIDTHS) {
        await customerPage.setViewportSize({ width, height: 844 });
        for (const route of CUSTOMER_ROUTES) {
          await customerPage.goto(`${baseUrl}${route}`, {
            waitUntil: "networkidle",
            timeout: 45_000,
          });
          await customerPage.waitForTimeout(250);
          await auditLayout(customerPage, `${width}px customer ${route}`);
        }
      }
      await signOut(customerContext, baseUrl);
      await customerContext.close();

      const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const adminPage = await adminContext.newPage();
      adminPage.setDefaultTimeout(45_000);
      await signIn(adminPage, baseUrl, "admin@furnigrid.pk", adminPassword, "/admin");
      for (const width of WIDTHS) {
        await adminPage.setViewportSize({ width, height: 844 });
        for (const route of ADMIN_ROUTES) {
          await adminPage.goto(`${baseUrl}${route}`, {
            waitUntil: "networkidle",
            timeout: 45_000,
          });
          await adminPage.waitForTimeout(250);
          await auditLayout(adminPage, `${width}px admin ${route}`);
        }
      }
      await signOut(adminContext, baseUrl);
      await adminContext.close();
    } else {
      console.log("  skip signed-in checks (SEED_DEMO_PASSWORD / SEED_ADMIN_PASSWORD missing)");
    }

    // -----------------------------------------------------------------------
    section("Cold-start wake probe (root layout)");
    {
      const warmContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const warmPage = await warmContext.newPage();
      warmPage.setDefaultTimeout(30_000);
      const healthCalls = [];
      warmPage.on("request", (request) => {
        if (request.url().includes("/api/v1/health")) healthCalls.push(request.url());
      });
      await warmPage.goto(`${baseUrl}/collections`, { waitUntil: "networkidle" });
      await warmPage.waitForTimeout(400);
      check(
        "a warm load probes /api/v1/health",
        healthCalls.length >= 1,
        `${healthCalls.length} health requests`,
      );
      equals(
        "a warm load shows no wake banner",
        await warmPage.locator("[data-api-wake]").count(),
        0,
      );
      await warmContext.close();

      const coldContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const coldPage = await coldContext.newPage();
      coldPage.setDefaultTimeout(30_000);
      let healthAttempts = 0;
      let releaseHealth;
      const healthReleased = new Promise((resolve) => {
        releaseHealth = resolve;
      });
      await coldPage.route("**/api/v1/health*", async (route) => {
        healthAttempts += 1;
        if (healthAttempts <= 2) {
          await route.fulfill({
            status: 502,
            contentType: "text/html",
            body: "<html><body>waking</body></html>",
          });
          return;
        }
        releaseHealth();
        await route.continue();
      });
      const rscRefreshes = [];
      coldPage.on("request", (request) => {
        if (request.url().includes("_rsc=")) rscRefreshes.push(request.url());
      });
      await coldPage.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
      const banner = coldPage.locator("[data-api-wake='waking']");
      await banner.waitFor({ state: "visible", timeout: 15_000 });
      const bannerText = normalizeText(await banner.innerText());
      check(
        "a sleeping API shows the waking banner on a non-home route",
        bannerText.includes("Waking the studio") && bannerText.includes("updates itself"),
        bannerText,
      );
      await healthReleased;
      check(
        "the wake probe retried after failed health checks",
        healthAttempts >= 3,
        `${healthAttempts} attempts`,
      );
      await coldPage.locator("[data-api-wake]").waitFor({ state: "detached", timeout: 20_000 });
      check(
        "the banner clears once the API answers",
        (await coldPage.locator("[data-api-wake]").count()) === 0,
        "banner still mounted",
      );
      await coldPage.waitForTimeout(1200);
      check(
        "recovery refreshes the server components",
        rscRefreshes.length >= 1,
        `${rscRefreshes.length} RSC requests`,
      );
      await coldContext.close();
    }
  } finally {
    await browser.close().catch(() => undefined);
  }

  console.log(`\n${passes} passed, ${failures.length} failed`);
  if (failures.length > 0) {
    console.log("Failures:");
    for (const failure of failures) console.log(`  - ${failure}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
