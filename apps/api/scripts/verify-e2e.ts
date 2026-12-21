/**
 * Day 19 end-to-end browser verification of the critical customer/admin
 * flows (SRS 14.3) that the API suites cannot prove through the real UI.
 *
 * Run against a running dev stack (pnpm dev):
 *   pnpm e2e:verify
 *   pnpm --filter @furnigrid/api verify:e2e -- --base-url http://localhost:3000
 *
 * Drives real Chrome/Edge through playwright-core against the real web app,
 * Next proxy, Express API, Better Auth session and database. Covers:
 * 3. customer signs in and saves a design from the studio,
 * 4. the saved design reopens with the same frozen snapshot and studio options,
 * 7. the quote request is submitted once and the same Idempotency-Key replays it,
 * 8. an admin reviews the quote and moves it to Under review with a note,
 * 9. another customer (or a customer on /admin) cannot read private records,
 * and the customer sees the updated status and history afterwards.
 *
 * Everything it creates is deleted through Prisma in `finally`.
 */

import { chromium, type Browser, type Page } from "playwright-core";

import { disconnectPrisma, getPrisma } from "@furnigrid/database";

import { env } from "../src/env.js";

const DESK_ID = "44444444-4444-4444-8444-444444444444";
const DESK_SLUG = "executive-desk";
const DEMO_EMAIL = "demo@furnigrid.pk";
const ADMIN_EMAIL = "admin@furnigrid.pk";

const COMPOUND_TOTAL_MINOR = 16_200_000;
const COMPOUND_TOTAL_TEXT = "PKR 162,000";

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

function equals(label: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) pass(label);
  else fail(label, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

/** formatPkr uses a non-breaking space before the amount; compare on one kind of space. */
function normalizeText(value: string | null | undefined) {
  return (value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function section(title: string) {
  console.log(`\n${title}`);
}

function parseArgs(argv: string[]) {
  let baseUrl = "http://localhost:3000";
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--base-url" && argv[index + 1]) {
      baseUrl = argv[index + 1]!;
      index += 1;
    }
  }
  return { baseUrl: baseUrl.replace(/\/+$/, "") };
}

async function launchBrowser(): Promise<Browser> {
  const attempts: { executablePath?: string; channel?: string }[] = [];
  if (process.env.CHROME_PATH) attempts.push({ executablePath: process.env.CHROME_PATH });
  attempts.push({ channel: "chrome" }, { channel: "msedge" });
  let lastError: unknown;
  for (const options of attempts) {
    try {
      return await chromium.launch({ headless: true, ...options });
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `Could not launch Chrome or Edge through playwright-core: ${
      lastError instanceof Error ? lastError.message : "unknown error"
    }`,
  );
}

async function signIn(
  page: Page,
  baseUrl: string,
  email: string,
  password: string,
  expectedPath = "/account",
) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle", timeout: 60_000 });
  // Make sure the client form has hydrated before typing into controlled inputs.
  await page.waitForTimeout(300);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(`**${expectedPath}`, { timeout: 30_000 });
  await page.locator("main").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(500);
}

async function main() {
  const { baseUrl } = parseArgs(process.argv);
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!demoPassword || !adminPassword) {
    throw new Error(
      "SEED_DEMO_PASSWORD and SEED_ADMIN_PASSWORD must be set in .env.local to sign in during E2E.",
    );
  }

  const reachable = await fetch(baseUrl)
    .then((response) => response.ok)
    .catch(() => false);
  if (!reachable) {
    throw new Error(`The dev server is not reachable at ${baseUrl}. Start it with pnpm dev first.`);
  }

  console.log(`Verifying critical E2E flows against ${baseUrl}`);
  const token = `E2E-${Date.now()}`;
  const designName = `E2E design ${token}`;
  const note = `E2E transition note ${token}`;
  const startedAt = new Date();
  const prisma = getPrisma();
  const workspace = await prisma.product.findUnique({
    where: { id: DESK_ID },
    select: { workspaceId: true },
  });
  const createdQuoteIds = new Set<string>();
  const createdDesignIds = new Set<string>();
  const createdUserEmails = new Set<string>();

  const browser = await launchBrowser();

  try {
    // -------------------------------------------------------------------
    section("Flow 2: a new customer registers through /register");
    const registerContext = await browser.newContext();
    const registerPage = await registerContext.newPage();
    const registerEmail = `e2e-register-${Date.now()}@example.test`;
    const registerName = "E2E New Customer";
    const registerPassword = "e2e-register-password-123";
    createdUserEmails.add(registerEmail);

    await registerPage.goto(`${baseUrl}/login`, { waitUntil: "networkidle", timeout: 60_000 });
    const createAccountLink = registerPage.getByRole("link", {
      name: "Create an account",
      exact: true,
    });
    await createAccountLink.waitFor({ timeout: 20_000 });
    await createAccountLink.click();
    await registerPage.waitForURL("**/register", { timeout: 20_000 });
    await registerPage
      .getByRole("heading", { name: "Create account", exact: true })
      .waitFor({ timeout: 20_000 });
    pass("the login page links to the public registration page");
    await registerPage.waitForTimeout(300);

    await registerPage.getByLabel("Name").fill(registerName);
    await registerPage.getByLabel("Email").fill(registerEmail);
    await registerPage.getByLabel("Password").fill(registerPassword);
    await registerPage.getByRole("button", { name: "Create account", exact: true }).click();
    await registerPage.waitForURL("**/account", { timeout: 30_000 });
    await registerPage.locator("main").waitFor({ timeout: 30_000 });
    await registerPage
      .getByRole("heading", { level: 1, name: /Good (morning|afternoon|evening), E2E/ })
      .waitFor({ timeout: 30_000 });
    const accountText = normalizeText(await registerPage.locator("main").innerText());
    check(
      "registration lands on the customer dashboard",
      accountText.includes("E2E") && accountText.toLowerCase().includes("overview"),
      accountText.slice(0, 200),
    );
    pass("a new customer registers and reaches /account");

    const registeredUser = await prisma.user.findUnique({
      where: { email: registerEmail },
      select: { id: true, memberships: { select: { role: true } } },
    });
    check("registration persisted the user", registeredUser !== null);
    equals(
      "registration provisioned a CUSTOMER membership",
      registeredUser?.memberships.map((membership) => membership.role),
      ["CUSTOMER"],
    );

    await registerPage.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
    await registerPage
      .getByText("Customers cannot open the admin workspace")
      .waitFor({ timeout: 20_000 });
    pass("a self-registered customer cannot open the admin workspace");
    await registerContext.close();

    // -------------------------------------------------------------------
    section("Flow 3: a customer signs in and saves a design from the studio");
    const demoContext = await browser.newContext();
    const page = await demoContext.newPage();
    await signIn(page, baseUrl, DEMO_EMAIL, demoPassword);
    pass("customer signs in with the seeded account");

    await page.goto(`${baseUrl}/products/${DESK_SLUG}#preview`, {
      waitUntil: "networkidle",
      timeout: 60_000,
    });
    await page.locator('[data-price-status="valid"]').waitFor({ timeout: 45_000 });
    pass("studio loads with a valid server estimate");

    await page.locator('input[name="preview-finish"][value="walnut"]').click({ force: true });
    await page.locator('input[name="preview-hardware"][value="brass"]').click({ force: true });
    await page
      .locator('input[name="preview-storage"][value="seven_drawers"]')
      .click({ force: true });
    await page.locator(`[data-price-total="${COMPOUND_TOTAL_MINOR}"]`).waitFor({ timeout: 20_000 });
    pass(`option changes update the server-priced total to ${COMPOUND_TOTAL_TEXT}`);

    await page.locator("#design-name").fill(designName);
    await page.getByRole("button", { name: "Save design", exact: true }).click();
    await page.locator('p:has-text("Saved.")').waitFor({ timeout: 20_000 });
    pass("customer saves the configured design");

    // -------------------------------------------------------------------
    section("Flow 4: the saved design reopens with the same frozen snapshot");
    await page.goto(`${baseUrl}/account/designs`, { waitUntil: "networkidle" });
    const designRow = page.locator("li", { hasText: designName }).first();
    await designRow.waitFor({ timeout: 20_000 });
    const reopenLink = designRow.getByRole("link", { name: "Reopen" });
    const reopenHref = await reopenLink.getAttribute("href");
    const designId = reopenHref?.match(/designs\/([0-9a-f-]{36})/)?.[1] ?? "";
    if (designId) createdDesignIds.add(designId);
    check(
      "the saved design is listed with a Reopen link",
      Boolean(designId),
      reopenHref ?? "no href",
    );

    await reopenLink.click();
    await page.getByRole("heading", { name: designName }).waitFor({ timeout: 20_000 });
    const snapshotText = normalizeText(await page.locator("main").innerText());
    check(
      "the reopened snapshot keeps the frozen PKR total",
      snapshotText.includes(COMPOUND_TOTAL_TEXT),
      snapshotText.slice(0, 400),
    );
    check(
      "the reopened snapshot keeps the selected options",
      snapshotText.includes("walnut") && snapshotText.includes("seven drawers"),
      snapshotText.slice(0, 400),
    );

    await page.getByRole("link", { name: "Continue in the studio" }).click();
    await page.locator('[data-price-status="valid"]').waitFor({ timeout: 45_000 });
    await page.locator(`[data-price-total="${COMPOUND_TOTAL_MINOR}"]`).waitFor({ timeout: 20_000 });
    check(
      "the studio restores the saved walnut finish",
      await page.locator('input[name="preview-finish"][value="walnut"]').isChecked(),
    );
    check(
      "the studio restores the saved seven-drawer storage",
      await page.locator('input[name="preview-storage"][value="seven_drawers"]').isChecked(),
    );
    check(
      "the studio confirms which design it reopened",
      normalizeText(await page.locator("main").innerText()).includes(`Reopened "${designName}"`),
    );

    // -------------------------------------------------------------------
    section("Flow 7: the quote is submitted once and the same Idempotency-Key replays it");
    await page.getByRole("button", { name: "Request a quote" }).click();
    await page.locator('input[name="fullName"]').fill("E2E Customer");
    await page.locator('input[name="phone"]').fill("+92 300 1234567");
    await page.locator('input[name="city"]').fill("Lahore");
    await page.locator('input[name="email"]').fill("e2e@example.pk");
    await page.locator('textarea[name="notes"]').fill(`E2E quote ${token}`);
    await page.getByRole("button", { name: "Review quote request" }).click();
    check(
      "the review step shows the server estimate before sending",
      normalizeText(await page.locator("main").innerText()).includes(COMPOUND_TOTAL_TEXT),
    );

    const captured = { key: "", body: "" };
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/quotes") {
        const key = request.headers()["idempotency-key"];
        const body = request.postData();
        if (key && body) {
          captured.key = key;
          captured.body = body;
        }
      }
    });

    await page.getByRole("button", { name: "Submit quote request" }).click();
    await page.getByText("Quote request received.").waitFor({ timeout: 30_000 });
    pass("the quote request is accepted");

    const submittedText = normalizeText(await page.locator("main").innerText());
    const reference = submittedText.match(/FG-\d{4}-\d{4}/)?.[0] ?? "";
    check("the quote gets a public reference", /^FG-\d{4}-\d{4}$/.test(reference), reference);
    const quoteHref = await page
      .getByRole("link", { name: "your quote requests" })
      .getAttribute("href");
    const quoteId = quoteHref?.split("/").pop() ?? "";
    if (quoteId) createdQuoteIds.add(quoteId);
    check("the submitted quote links to its detail page", Boolean(quoteId), quoteHref ?? "no href");
    check("the browser sent an Idempotency-Key", captured.key.length > 0);

    const replay = await page.evaluate(
      async ({ key, body }) => {
        const response = await fetch("/api/v1/quotes", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": key },
          body,
        });
        return {
          status: response.status,
          json: (await response.json()) as Record<string, unknown>,
        };
      },
      { key: captured.key, body: captured.body },
    );
    equals("replaying the same key returns 200 (not 201)", replay.status, 200);
    equals("replay returns the same quote id", replay.json.id, quoteId);
    equals("replay returns the same reference", replay.json.reference, reference);

    await page.goto(`${baseUrl}/account/quotes`, { waitUntil: "networkidle" });
    const quoteRow = page.locator("li", { hasText: reference }).first();
    await quoteRow.waitFor({ timeout: 20_000 });
    const quoteRowText = normalizeText(await quoteRow.innerText()).toLowerCase();
    check(
      "the customer's quote list shows the Submitted request with the frozen total",
      quoteRowText.includes("submitted") &&
        quoteRowText.includes(COMPOUND_TOTAL_TEXT.toLowerCase()),
      quoteRowText,
    );
    equals(
      "the replayed request did not create a second quote",
      await page.locator("li", { hasText: reference }).count(),
      1,
    );
    await quoteRow.getByRole("link", { name: "View details" }).click();
    await page.getByRole("heading", { name: reference }).waitFor({ timeout: 20_000 });
    const initialDetail = normalizeText(await page.locator("main").innerText());
    check(
      "quote detail shows the frozen estimate and initial history",
      initialDetail.includes(COMPOUND_TOTAL_TEXT) &&
        initialDetail.toLowerCase().includes("status history"),
      initialDetail.slice(0, 400),
    );

    // -------------------------------------------------------------------
    section("Flow 8: an admin reviews the quote and moves it to Under review");
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await signIn(adminPage, baseUrl, ADMIN_EMAIL, adminPassword, "/admin");
    pass("admin signs in with the seeded account");

    await adminPage.goto(`${baseUrl}/admin/quotes`, { waitUntil: "networkidle" });
    await adminPage
      .getByRole("heading", { name: "Review queue", exact: true })
      .waitFor({ timeout: 30_000 });
    await adminPage.locator('select:has(option[value="ALL"])').selectOption("SUBMITTED");
    const adminRow = adminPage.locator("ul li button", { hasText: reference }).first();
    await adminRow.waitFor({ timeout: 30_000 });
    pass("the new quote appears in the admin review queue");
    await adminRow.click();
    await adminPage.getByRole("heading", { name: reference }).waitFor({ timeout: 20_000 });

    await adminPage.locator('textarea[id$="-note"]').fill(note);
    await adminPage.getByRole("button", { name: "Move to Under review", exact: true }).click();
    await adminPage.getByText(`Moved ${reference} to Under review.`).waitFor({ timeout: 20_000 });
    pass("admin moves the quote to Under review with a note");

    // -------------------------------------------------------------------
    section("The customer sees the admin's status change and note");
    await page.goto(`${baseUrl}/account/quotes/${quoteId}`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: reference }).waitFor({ timeout: 20_000 });
    const updatedDetail = normalizeText(await page.locator("main").innerText());
    check("customer detail shows the Under review status", updatedDetail.includes("Under review"));
    check(
      "customer history shows the admin note",
      updatedDetail.includes(note),
      updatedDetail.slice(-400),
    );

    // -------------------------------------------------------------------
    section("Flow 9: private records stay private");
    await adminPage.goto(`${baseUrl}/account/designs/${designId}`, { waitUntil: "networkidle" });
    await adminPage
      .getByText("That design does not exist, or it belongs to someone else.")
      .waitFor({ timeout: 20_000 });
    pass("another customer cannot open a private design");

    await adminPage.goto(`${baseUrl}/account/quotes/${quoteId}`, { waitUntil: "networkidle" });
    await adminPage
      .getByText("That quote request does not exist, or it belongs to someone else.")
      .waitFor({ timeout: 20_000 });
    pass("another customer cannot open a private quote");

    await page.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
    await page.getByText("Customers cannot open the admin workspace").waitFor({ timeout: 20_000 });
    pass("a customer cannot open the admin workspace");
  } finally {
    await browser.close();

    // Clean up exactly what this run created, then its audit trail.
    for (const quoteId of createdQuoteIds) {
      const quote = await prisma.quoteRequest
        .findUnique({
          where: { id: quoteId },
          select: { snapshot: { select: { designId: true } } },
        })
        .catch(() => null);
      if (quote?.snapshot.designId) createdDesignIds.add(quote.snapshot.designId);
    }
    if (createdQuoteIds.size > 0) {
      await prisma.quoteRequest
        .deleteMany({ where: { id: { in: [...createdQuoteIds] } } })
        .catch(() => undefined);
    }
    // Also match by the run-specific name so a failure between save and the
    // list assertion cannot leak the design row.
    if (createdDesignIds.size > 0) {
      await prisma.design
        .deleteMany({ where: { id: { in: [...createdDesignIds] } } })
        .catch(() => undefined);
    }
    await prisma.design.deleteMany({ where: { name: designName } }).catch(() => undefined);
    if (createdUserEmails.size > 0) {
      await prisma.user
        .deleteMany({ where: { email: { in: [...createdUserEmails] } } })
        .catch(() => undefined);
    }
    if (workspace) {
      await prisma.auditLog
        .deleteMany({
          where: { workspaceId: workspace.workspaceId, createdAt: { gte: startedAt } },
        })
        .catch(() => undefined);
    }
    await disconnectPrisma();
  }
}

try {
  await main();
} catch (error) {
  console.error("verify-e2e crashed:", error);
  process.exitCode = 1;
}

console.log(`\n${passes} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
}
