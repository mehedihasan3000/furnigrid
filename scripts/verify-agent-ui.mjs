/**
 * Day 15 configurator agent panel verification (proposal preview + explicit apply).
 *
 * Run against a running dev stack (pnpm dev):
 *   pnpm agent-ui:verify
 *   node scripts/verify-agent-ui.mjs --base-url http://localhost:3000
 *
 * Drives real Chrome/Edge through playwright-core. The page, product data, and
 * `/api/v1/pricing/estimate` calls are real; only the `/api/v1/agent/*` calls
 * are fulfilled with deterministic fixtures so preview/apply and failure UX can
 * be asserted without spending Groq requests. The script checks:
 * - the proposal card shows the server preview labels/total and changes nothing
 *   before "Apply configuration" is clicked; apply then re-prices via the API,
 * - a preview for another product cannot be applied to this studio,
 * - conversation reuse and the lazy conversation create body,
 * - 429, 502 PROVIDER_ERROR, LIMIT_REACHED, 503 disabled, and client abort UX,
 * - the manual configurator keeps working while errors/disabled/panel hidden,
 * - no design/quote write requests happen, and the mobile layout does not overflow.
 */

import { randomUUID } from "node:crypto";

import { chromium } from "playwright-core";

const DESK_ID = "44444444-4444-4444-8444-444444444444";
const CHAIR_ID = "55555555-5555-4555-8555-555555555555";
const CONVERSATION_ID = "12345678-1234-4123-8123-123456789abc";
const HISTORY_ID = "22345678-2234-4234-8234-223456789abc";
const RUN_ID = "87654321-4321-4321-8321-cba987654321";
const TEST_BRIEF = "Walnut desk with seven drawers under PKR 170,000.";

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

/** formatPkr uses a non-breaking space before the amount; compare on one kind of space. */
function normalizeText(value) {
  return (value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function section(title) {
  console.log(`\n${title}`);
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

function makeEstimate({ basePriceMinor, adjustments, totalMinor }) {
  return {
    currency: "PKR",
    basePriceMinor,
    adjustments,
    totalMinor,
    pricedAt: new Date().toISOString(),
    priceRuleVersion: 1,
  };
}

const DESK_SELECTIONS = { finish: "walnut", hardware: "brass", storage: "seven_drawers" };
const DESK_ESTIMATE = makeEstimate({
  basePriceMinor: 12_000_000,
  adjustments: [
    { label: "Wood finish: Walnut", amountMinor: 1_800_000 },
    { label: "Storage: Seven drawers", amountMinor: 2_400_000 },
  ],
  totalMinor: 16_200_000,
});
const DESK_PROPOSAL = {
  productId: DESK_ID,
  schemaVersion: 1,
  configuration: { selections: DESK_SELECTIONS },
  estimatedTotalMinor: 16_200_000,
  currency: "PKR",
  requiresUserApproval: true,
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

const CHAIR_ESTIMATE = makeEstimate({
  basePriceMinor: 5_500_000,
  adjustments: [],
  totalMinor: 5_500_000,
});
const CHAIR_PROPOSAL = {
  productId: CHAIR_ID,
  schemaVersion: 1,
  configuration: { selections: { finish: "sheesham" } },
  estimatedTotalMinor: 5_500_000,
  currency: "PKR",
  requiresUserApproval: true,
};
const CHAIR_PREVIEW = {
  productId: CHAIR_ID,
  productName: "Lahore Lounge Chair",
  productSlug: "lahore-lounge-chair",
  schemaVersion: 1,
  configuration: { selections: { finish: "sheesham" } },
  selections: [
    {
      group: "finish",
      groupLabel: "Wood finish",
      option: "sheesham",
      optionLabel: "Sheesham",
      priceAdjustmentMinor: 0,
    },
  ],
  estimate: CHAIR_ESTIMATE,
  requiresUserApproval: true,
};

function messageReply({
  status = "COMPLETED",
  message = "Here is a configuration that fits your brief.",
  proposal = null,
  preview = null,
  toolCalls = [{ tool: "search_products", status: "ok", durationMs: 42 }],
}) {
  return {
    runId: RUN_ID,
    status,
    message,
    proposal,
    preview,
    toolCalls,
    ...(preview ? { estimate: preview.estimate } : {}),
  };
}

function jsonResponse(status, body) {
  return {
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  };
}

function errorResponse(status, code, message) {
  return jsonResponse(status, {
    error: { code, message, requestId: "agent-ui-verify" },
  });
}

/**
 * Installs deterministic agent fixtures for one page. `onMessage` receives
 * `{ body, index, request }` and returns a Response object or a promise of one.
 */
async function stubAgent(page, { onCreate, onMessage, onList, onDetail, onDelete }) {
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
      if (onCreate) {
        const response = await onCreate({ body, request });
        await route.fulfill(response);
        return;
      }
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
      const query = Object.fromEntries(url.searchParams.entries());
      const entry = { path, query };
      calls.list.push(entry);
      if (onList) {
        await route.fulfill(await onList({ ...entry, request }));
        return;
      }
      await route.fulfill(jsonResponse(200, { data: [] }));
      return;
    }

    const messageMatch = path.match(/^\/api\/v1\/agent\/conversations\/([^/]+)\/messages$/);
    if (request.method() === "POST" && messageMatch) {
      const index = calls.message.length;
      const entry = { path, conversationId: messageMatch[1], body, index };
      calls.message.push(entry);
      const response = await onMessage({ ...entry, request });
      if (!response) return;
      try {
        await route.fulfill(response);
      } catch {
        // The browser may have aborted the request (cancel test) before fulfil.
      }
      return;
    }

    const conversationMatch = path.match(/^\/api\/v1\/agent\/conversations\/([^/]+)$/);
    if (request.method() === "GET" && conversationMatch) {
      const entry = { path, conversationId: conversationMatch[1] };
      calls.detail.push(entry);
      if (onDetail) {
        await route.fulfill(await onDetail({ ...entry, request }));
        return;
      }
      await route.fulfill(errorResponse(404, "NOT_FOUND", "That conversation does not exist."));
      return;
    }

    if (request.method() === "DELETE" && conversationMatch) {
      const entry = { path, conversationId: conversationMatch[1] };
      calls.delete.push(entry);
      if (onDelete) {
        await route.fulfill(await onDelete({ ...entry, request }));
        return;
      }
      await route.fulfill({ status: 204, body: "" });
      return;
    }

    calls.other.push({ method: request.method(), path, body });
    await route.fulfill(errorResponse(404, "NOT_FOUND", "Unstubbed agent route."));
  });

  return calls;
}

function trackRequests(page) {
  const requests = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    let body = null;
    try {
      body = request.postData() ? JSON.parse(request.postData()) : null;
    } catch {
      body = null;
    }
    requests.push({ method: request.method(), path: url.pathname, body });
  });
  return requests;
}

async function openStudio(page, baseUrl) {
  await page.goto(`${baseUrl}/products/executive-desk`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.locator('[data-price-status="valid"]').waitFor({ timeout: 30_000 });
  await page.locator("[data-price-total]").waitFor({ timeout: 10_000 });
  // The agent panel is a lazy client chunk; wait for it to mount.
  await page.locator("[data-agent-panel]").waitFor({ timeout: 30_000 });
}

async function priceTotal(page) {
  return normalizeText(await page.locator("[data-price-total]").textContent());
}

async function waitForTotal(page, minor) {
  await page.locator(`[data-price-total="${minor}"]`).waitFor({ timeout: 20_000 });
}

function radio(page, group, option) {
  return page.locator(`input[name="preview-${group}"][value="${option}"]`);
}

/** The styled pill is the label; clicking the visually hidden radio is not what a user does. */
function optionPill(page, group, option) {
  return page.locator(`label:has(input[name="preview-${group}"][value="${option}"])`);
}

function pricingRequests(requests) {
  return requests.filter(
    (request) => request.method === "POST" && request.path === "/api/v1/pricing/estimate",
  );
}

async function main() {
  const { baseUrl } = parseArgs(process.argv.slice(2));
  console.log(`FurniGrid agent UI verification against ${baseUrl}`);

  try {
    const health = await fetch(`${baseUrl}/products/executive-desk`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!health.ok) {
      throw new Error(`product page returned ${health.status}`);
    }
  } catch (error) {
    console.error(
      `Cannot reach ${baseUrl}. Start the stack with \`pnpm dev\` first (${error?.message ?? error}).`,
    );
    process.exit(1);
  }

  const browser = await launchBrowser();
  const pageErrors = [];

  try {
    // ---------------------------------------------------------------------
    section("Proposal preview and explicit apply (desktop)");
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (error) => pageErrors.push(`main: ${error.message}`));
    const requests = trackRequests(page);
    let replyIndex = 0;
    const calls = await stubAgent(page, {
      onMessage: () => {
        if (replyIndex === 0) {
          replyIndex += 1;
          return jsonResponse(
            200,
            messageReply({
              message:
                "I recommend walnut with brass hardware and seven drawers. It fits under PKR 170,000.",
              proposal: DESK_PROPOSAL,
              preview: DESK_PREVIEW,
              toolCalls: [
                { tool: "search_products", status: "ok", durationMs: 35 },
                { tool: "validate_configuration", status: "ok", durationMs: 12 },
                { tool: "prepare_configuration_preview", status: "ok", durationMs: 18 },
              ],
            }),
          );
        }
        replyIndex += 1;
        return jsonResponse(
          200,
          messageReply({
            message: "The lounge chair is another piece; open it to apply a chair configuration.",
            proposal: CHAIR_PROPOSAL,
            preview: CHAIR_PREVIEW,
            toolCalls: [{ tool: "search_products", status: "ok", durationMs: 20 }],
          }),
        );
      },
    });

    await openStudio(page, baseUrl);
    equals("initial studio estimate is the base setup", await priceTotal(page), "PKR 120,000");
    check(
      "agent panel is visible with heading and labelled input",
      (await page.getByRole("heading", { name: "Describe the setup you want" }).count()) === 1 &&
        (await page.getByLabel("Message to the design agent").count()) === 1,
    );
    equals("conversation is created lazily (nothing on page load)", calls.create.length, 0);
    // React Strict Mode in dev can run the mount effect twice; track the baseline dynamically.
    const baselinePricingCalls = pricingRequests(requests).length;
    check("initial page load prices the default setup", baselinePricingCalls >= 1);
    const requestCountBeforeAgent = requests.length;

    await page.getByLabel("Message to the design agent").fill(TEST_BRIEF);
    await page.getByRole("button", { name: "Ask agent", exact: true }).click();
    await page.locator("[data-proposal-card]").waitFor();
    await page.getByText("Proposed configuration").waitFor();

    equals("conversation create called once", calls.create.length, 1);
    equals("create body carries the current product", calls.create[0]?.body, {
      productId: DESK_ID,
    });
    equals(
      "message goes to the new conversation",
      calls.message[0]?.conversationId,
      CONVERSATION_ID,
    );
    equals("message body carries the typed brief", calls.message[0]?.body, { message: TEST_BRIEF });
    check(
      "assistant message and tool trace are shown",
      (await page
        .getByText("I recommend walnut with brass hardware and seven drawers.")
        .count()) === 1 && (await page.getByText(/Checked 3 steps/).count()) === 1,
    );

    const firstCard = page.locator("[data-proposal-card]").first();
    const cardText = normalizeText(await firstCard.textContent());
    check(
      "proposal card lists labelled preview selections",
      ["Wood finish:", "Walnut", "Hardware:", "Brass", "Storage:", "Seven drawers"].every((text) =>
        cardText.includes(text),
      ),
    );
    check(
      "proposal card shows PKR adjustments via formatPkr",
      cardText.includes("+ PKR 18,000") &&
        cardText.includes("+ PKR 24,000") &&
        cardText.includes("Included"),
    );
    check(
      "proposal total uses the server estimate (PKR 162,000)",
      normalizeText(await firstCard.locator("[data-proposal-total]").textContent()) ===
        "PKR 162,000" &&
        (await firstCard.locator("[data-proposal-total]").getAttribute("data-proposal-total")) ===
          "16200000",
    );
    check(
      "proposal card says it is preview only and requires Apply",
      cardText.includes("Preview only") && cardText.includes("Apply configuration"),
    );

    // Nothing is allowed to change before the explicit click.
    equals("proposal does not change the studio estimate", await priceTotal(page), "PKR 120,000");
    check(
      "proposal does not change the selected options",
      (await radio(page, "finish", "sheesham").isChecked()) &&
        !(await radio(page, "finish", "walnut").isChecked()) &&
        !(await radio(page, "storage", "seven_drawers").isChecked()),
    );
    const requestsAfterProposal = requests.slice(requestCountBeforeAgent);
    check(
      "proposal alone triggers no estimate, design, or quote request",
      !requestsAfterProposal.some(
        (request) =>
          request.method === "POST" &&
          (request.path === "/api/v1/pricing/estimate" ||
            request.path.startsWith("/api/v1/me/designs") ||
            request.path.startsWith("/api/v1/me/quotes")),
      ),
    );

    const applyButton = firstCard.getByRole("button", { name: "Apply configuration" });
    check("Apply configuration button is present", (await applyButton.count()) === 1);
    await applyButton.click();
    await waitForTotal(page, 16_200_000);

    check(
      "applying updates the studio selections",
      (await radio(page, "finish", "walnut").isChecked()) &&
        (await radio(page, "hardware", "brass").isChecked()) &&
        (await radio(page, "storage", "seven_drawers").isChecked()),
    );
    equals(
      "studio estimate after apply is the server PKR 162,000",
      await priceTotal(page),
      "PKR 162,000",
    );
    const applyRequests = pricingRequests(requests);
    equals(
      "apply triggers one additional server re-price",
      applyRequests.length,
      baselinePricingCalls + 1,
    );
    equals(
      "re-price sends the approved proposal selections",
      applyRequests.at(-1)?.body?.configuration,
      { selections: DESK_SELECTIONS },
    );
    check(
      "applied button state and status notice are shown",
      (await firstCard.getByRole("button", { name: "Applied to the configurator" }).isDisabled()) &&
        (await page.getByText(/Applied the proposal to the configurator/).count()) === 1,
    );
    check(
      "apply does not save a design or submit a quote",
      !requests.some(
        (request) =>
          request.method === "POST" &&
          (request.path.startsWith("/api/v1/me/designs") ||
            request.path.startsWith("/api/v1/me/quotes")),
      ),
    );

    // Follow-up turn reuses the same conversation and a foreign-product preview cannot be applied.
    const followUp = "Show me a lounge chair option too.";
    await page.getByLabel("Message to the design agent").fill(followUp);
    await page.getByRole("button", { name: "Ask agent", exact: true }).click();
    await page.locator("[data-proposal-card]").nth(1).waitFor();
    equals("follow-up reuses the same conversation (no new create)", calls.create.length, 1);
    equals(
      "follow-up posts to the same conversation id",
      calls.message[1]?.conversationId,
      CONVERSATION_ID,
    );
    equals("follow-up body carries the new brief", calls.message[1]?.body, { message: followUp });
    const secondCard = page.locator("[data-proposal-card]").nth(1);
    const secondText = normalizeText(await secondCard.textContent());
    check(
      "other-product preview explains it is another piece",
      secondText.includes("Lahore Lounge Chair") &&
        secondText.includes("Nothing changed in this configurator"),
    );
    check(
      "other-product preview has no Apply button",
      (await secondCard.getByRole("button", { name: "Apply configuration" }).count()) === 0,
    );
    const chairLink = secondCard.getByRole("link", { name: "Open Lahore Lounge Chair" });
    check(
      "other-product preview links to that product page",
      (await chairLink.count()) === 1 &&
        (await chairLink.getAttribute("href")) === "/products/lahore-lounge-chair",
    );
    equals(
      "other-product preview leaves the studio price unchanged",
      await priceTotal(page),
      "PKR 162,000",
    );
    check(
      "other-product preview leaves the studio selections unchanged",
      (await radio(page, "finish", "walnut").isChecked()) &&
        (await radio(page, "storage", "seven_drawers").isChecked()),
    );

    // Panel can be hidden without affecting the manual configurator.
    await page.getByRole("button", { name: "Hide", exact: true }).click();
    check(
      "hiding the panel collapses its body",
      (await page.locator("#agent-panel-body").count()) === 0 &&
        (await page.getByRole("button", { name: "Ask the agent", exact: true }).count()) === 1,
    );
    await optionPill(page, "finish", "oak").click();
    await waitForTotal(page, 15_300_000);
    equals(
      "manual option changes still price with the panel hidden",
      await priceTotal(page),
      "PKR 153,000",
    );
    await page.getByRole("button", { name: "Ask the agent", exact: true }).click();
    check(
      "reopening the panel keeps the conversation",
      (await page.locator("[data-proposal-card]").count()) === 2,
    );
    check("main flow had no uncaught page errors", pageErrors.length === 0, pageErrors.join("; "));
    await context.close();

    // ---------------------------------------------------------------------
    section("Rate limit, provider error, and limit-reached states");
    const errorContext = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const errorPage = await errorContext.newPage();
    errorPage.setDefaultTimeout(20_000);
    errorPage.on("pageerror", (error) => pageErrors.push(`errors: ${error.message}`));
    let errorReplyIndex = 0;
    const errorCalls = await stubAgent(errorPage, {
      onMessage: () => {
        const index = errorReplyIndex;
        errorReplyIndex += 1;
        if (index === 0) {
          return errorResponse(429, "RATE_LIMITED", "Too many requests. Try again shortly.");
        }
        if (index === 1) {
          return errorResponse(
            502,
            "PROVIDER_ERROR",
            "The assistant is temporarily unavailable. Try again shortly.",
          );
        }
        return jsonResponse(
          200,
          messageReply({
            status: "LIMIT_REACHED",
            message: "I reached the tool limit for this request. Try narrowing the brief.",
            toolCalls: [{ tool: "search_products", status: "ok", durationMs: 28 }],
          }),
        );
      },
    });
    await openStudio(errorPage, baseUrl);
    const errorBrief = "Oak desk with steel hardware.";
    await errorPage.getByLabel("Message to the design agent").fill(errorBrief);
    await errorPage.getByRole("button", { name: "Ask agent", exact: true }).click();
    const errorPanel = errorPage.locator("[data-agent-panel]");
    const errorAlert = errorPanel.getByRole("alert");
    await errorAlert.waitFor();
    check(
      "429 shows the busy message with a retry action",
      normalizeText(await errorAlert.textContent()).includes(
        "The assistant is busy. Try again in a minute or use the manual configurator above.",
      ) && (await errorAlert.getByRole("button", { name: "Retry" }).count()) === 1,
    );
    check(
      "failed turn shows no proposal card",
      (await errorPage.locator("[data-proposal-card]").count()) === 0,
    );

    await errorAlert.getByRole("button", { name: "Retry" }).click();
    await errorPage.getByText(/could not finish that request/).waitFor();
    const providerAlert = errorPanel.getByRole("alert");
    check(
      "502 PROVIDER_ERROR shows a non-blocking banner",
      normalizeText(await providerAlert.textContent()).includes("Nothing was applied") &&
        (await errorPage.locator("[data-proposal-card]").count()) === 0,
    );
    equals(
      "retry did not duplicate the user bubble",
      await errorPanel
        .getByRole("list", { name: "Conversation with the design agent" })
        .locator(":scope > li")
        .count(),
      1,
    );

    // Manual configurator still works after provider failures.
    await optionPill(errorPage, "finish", "oak").click();
    await waitForTotal(errorPage, 12_900_000);
    equals(
      "manual configurator still prices after provider failure",
      await priceTotal(errorPage),
      "PKR 129,000",
    );
    check(
      "failed turns created no proposal and no retry request to designs/quotes",
      (await errorPage.locator("[data-proposal-card]").count()) === 0 &&
        errorCalls.create.length === 1,
    );

    await providerAlert.getByRole("button", { name: "Retry" }).click();
    await errorPage.getByText(/I reached the tool limit/).waitFor();
    check(
      "LIMIT_REACHED shows a friendly assistant message with a status badge",
      (await errorPage.getByText("Stopped at the limit").count()) === 1 &&
        (await errorPage.locator("[data-proposal-card]").count()) === 0 &&
        (await errorPage.getByRole("button", { name: "Apply configuration" }).count()) === 0,
    );
    equals("all three attempts reused the same conversation", errorCalls.create.length, 1);
    equals("retries sent the same brief three times", errorCalls.message.length, 3);
    check(
      "provider error flow had no uncaught page errors",
      pageErrors.filter((entry) => entry.startsWith("errors:")).length === 0,
    );
    await errorContext.close();

    // ---------------------------------------------------------------------
    section("Agent disabled (503 SERVICE_UNAVAILABLE)");
    const disabledContext = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const disabledPage = await disabledContext.newPage();
    disabledPage.setDefaultTimeout(20_000);
    disabledPage.on("pageerror", (error) => pageErrors.push(`disabled: ${error.message}`));
    await stubAgent(disabledPage, {
      onCreate: () =>
        errorResponse(
          503,
          "SERVICE_UNAVAILABLE",
          "The AI assistant is not configured right now. The manual configurator is still available.",
        ),
      onMessage: () => {
        throw new Error("message route must not be called when conversation create returns 503");
      },
    });
    await openStudio(disabledPage, baseUrl);
    await disabledPage.getByLabel("Message to the design agent").fill(TEST_BRIEF);
    await disabledPage.getByRole("button", { name: "Ask agent", exact: true }).click();
    const disabledPanel = disabledPage.locator("[data-agent-panel]");
    await disabledPage.locator('[data-agent-panel][data-agent-state="unavailable"]').waitFor();
    check(
      "503 disables the panel with an explanatory note",
      normalizeText(await disabledPanel.textContent()).includes(
        "The design agent is not available right now. Use the manual options above - they work as usual.",
      ) &&
        (await disabledPage.getByLabel("Message to the design agent").isDisabled()) &&
        (await disabledPage.getByRole("button", { name: "Ask agent", exact: true }).isDisabled()),
    );
    await optionPill(disabledPage, "finish", "walnut").click();
    await waitForTotal(disabledPage, 13_800_000);
    equals(
      "manual configurator still works with the agent disabled",
      await priceTotal(disabledPage),
      "PKR 138,000",
    );
    await disabledContext.close();

    // ---------------------------------------------------------------------
    section("Cancel request (client abort)");
    const cancelContext = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const cancelPage = await cancelContext.newPage();
    cancelPage.setDefaultTimeout(20_000);
    cancelPage.on("pageerror", (error) => pageErrors.push(`cancel: ${error.message}`));
    let releaseMessage;
    const messageGate = new Promise((resolve) => {
      releaseMessage = resolve;
    });
    await stubAgent(cancelPage, {
      onMessage: async () => {
        await messageGate;
        return jsonResponse(
          200,
          messageReply({
            proposal: DESK_PROPOSAL,
            preview: DESK_PREVIEW,
          }),
        );
      },
    });
    await openStudio(cancelPage, baseUrl);
    await cancelPage.getByLabel("Message to the design agent").fill(TEST_BRIEF);
    await cancelPage.getByRole("button", { name: "Ask agent", exact: true }).click();
    await cancelPage.getByText("Checking the catalogue and pricing...").waitFor();
    await cancelPage.getByRole("button", { name: "Cancel request" }).click();
    await cancelPage
      .getByText("Cancelled waiting for the assistant. Nothing was applied to the configurator.")
      .waitFor();
    check(
      "cancel clears the pending state and restores the brief",
      (await cancelPage.getByLabel("Message to the design agent").isEnabled()) &&
        (await cancelPage.getByLabel("Message to the design agent").inputValue()) === TEST_BRIEF &&
        (await cancelPage.locator("[data-proposal-card]").count()) === 0,
    );
    equals(
      "cancelled request changes nothing in the studio",
      await priceTotal(cancelPage),
      "PKR 120,000",
    );
    releaseMessage();
    await cancelContext.close();

    // ---------------------------------------------------------------------
    section("Conversation history: reopen, continue, new, delete");
    const historyContext = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const historyPage = await historyContext.newPage();
    historyPage.setDefaultTimeout(20_000);
    historyPage.on("pageerror", (error) => pageErrors.push(`history: ${error.message}`));
    const historyRequests = trackRequests(historyPage);
    const historyCreatedAt = "2026-12-18T09:15:00.000Z";
    const historyLastAt = "2026-12-18T09:20:00.000Z";
    const historySummary = {
      id: HISTORY_ID,
      productId: DESK_ID,
      createdAt: historyCreatedAt,
      messageCount: 2,
      lastMessageAt: historyLastAt,
    };
    const historyDetailMessages = [
      {
        id: "32345678-3234-4234-8234-323456789abc",
        role: "user",
        content: "Earlier brief: a walnut desk with seven drawers.",
        proposal: null,
        preview: null,
        createdAt: historyCreatedAt,
      },
      {
        id: "42345678-4234-4234-8234-423456789abc",
        role: "assistant",
        content: "Earlier recommendation: walnut with brass hardware and seven drawers.",
        proposal: DESK_PROPOSAL,
        preview: DESK_PREVIEW,
        createdAt: historyLastAt,
      },
    ];
    let historyDeleted = false;
    const historyCalls = await stubAgent(historyPage, {
      onList: () => jsonResponse(200, { data: historyDeleted ? [] : [historySummary] }),
      onDetail: () =>
        jsonResponse(200, {
          id: HISTORY_ID,
          productId: DESK_ID,
          createdAt: historyCreatedAt,
          messages: historyDetailMessages,
        }),
      onDelete: () => {
        historyDeleted = true;
        return { status: 204, body: "" };
      },
      onMessage: () =>
        jsonResponse(
          200,
          messageReply({
            message: "Brass hardware is already included in that configuration.",
            proposal: DESK_PROPOSAL,
            preview: DESK_PREVIEW,
          }),
        ),
    });
    await openStudio(historyPage, baseUrl);
    const historyDetails = historyPage.locator("[data-agent-history]");
    await historyDetails.waitFor();
    check(
      "earlier conversations are listed from the server",
      normalizeText(await historyDetails.locator("summary").textContent()) ===
        "Earlier conversations (1)" &&
        (await historyPage.locator(`[data-conversation-id="${HISTORY_ID}"]`).count()) === 1,
    );
    check(
      "history request is scoped to this product",
      historyCalls.list.length >= 1 &&
        historyCalls.list.every(
          (entry) => entry.query.productId === DESK_ID && entry.query.limit === "5",
        ),
    );
    await historyDetails.locator("summary").click();
    await historyPage
      .locator(`[data-conversation-id="${HISTORY_ID}"]`)
      .getByRole("button", { name: "Open", exact: true })
      .click();
    await historyPage.getByText(/Earlier recommendation: walnut with brass hardware/).waitFor();
    const restoredCard = historyPage.locator("[data-proposal-card]");
    check(
      "opening a history item restores its messages and proposal card",
      historyCalls.detail.length === 1 &&
        historyCalls.detail[0]?.conversationId === HISTORY_ID &&
        (await restoredCard.count()) === 1 &&
        normalizeText(await restoredCard.locator("[data-proposal-total]").textContent()) ===
          "PKR 162,000" &&
        (await historyPage.getByText(/Loaded an earlier conversation/).count()) === 1,
    );
    equals(
      "restoring history does not apply the proposal",
      await priceTotal(historyPage),
      "PKR 120,000",
    );
    await restoredCard.getByRole("button", { name: "Apply configuration" }).click();
    await waitForTotal(historyPage, 16_200_000);
    equals(
      "a restored proposal still applies only after the explicit click",
      await priceTotal(historyPage),
      "PKR 162,000",
    );
    await historyPage.getByLabel("Message to the design agent").fill("Add brass hardware.");
    await historyPage.getByRole("button", { name: "Ask agent", exact: true }).click();
    await historyPage.getByText(/Brass hardware is already included/).waitFor();
    check(
      "continuing a reopened conversation reuses its id",
      historyCalls.create.length === 0 &&
        historyCalls.message.length === 1 &&
        historyCalls.message[0]?.conversationId === HISTORY_ID &&
        historyCalls.message[0]?.body?.message === "Add brass hardware.",
    );
    await historyPage.getByRole("button", { name: "New conversation", exact: true }).click();
    check(
      "new conversation clears the panel but keeps the history list",
      (await historyPage.getByText(/Started a new conversation/).count()) === 1 &&
        (await historyPage.locator("[data-proposal-card]").count()) === 0 &&
        (await historyPage.locator(`[data-conversation-id="${HISTORY_ID}"]`).count()) === 1,
    );
    const historyDetailsAfterNew = historyPage.locator("[data-agent-history]");
    if (!(await historyDetailsAfterNew.evaluate((element) => element.open))) {
      await historyDetailsAfterNew.locator("summary").click();
    }
    await historyPage
      .locator(`[data-conversation-id="${HISTORY_ID}"]`)
      .getByRole("button", { name: "Open", exact: true })
      .click();
    await historyPage.getByText(/Earlier recommendation: walnut with brass hardware/).waitFor();
    const historyItem = historyPage.locator(`[data-conversation-id="${HISTORY_ID}"]`);
    await historyItem.getByRole("button", { name: "Delete", exact: true }).click();
    check(
      "delete asks for an inline confirmation first",
      historyCalls.delete.length === 0 &&
        (await historyItem.getByRole("button", { name: "Confirm delete" }).count()) === 1,
    );
    await historyItem.getByRole("button", { name: "Confirm delete" }).click();
    await historyPage.getByText("Conversation deleted.").waitFor();
    check(
      "deleting removes the conversation from history and clears the open panel",
      historyCalls.delete.length === 1 &&
        historyCalls.delete[0]?.conversationId === HISTORY_ID &&
        (await historyPage.locator("[data-agent-history]").count()) === 0 &&
        (await historyPage.locator("[data-proposal-card]").count()) === 0,
    );
    check(
      "history flow writes no design or quote",
      !historyRequests.some(
        (request) =>
          request.method === "POST" &&
          (request.path.startsWith("/api/v1/me/designs") ||
            request.path.startsWith("/api/v1/me/quotes")),
      ),
    );
    check(
      "history flow had no uncaught page errors",
      pageErrors.filter((entry) => entry.startsWith("history:")).length === 0,
      pageErrors.filter((entry) => entry.startsWith("history:")).join("; "),
    );
    await historyContext.close();

    // ---------------------------------------------------------------------
    section("Mobile layout and example brief");
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileContext.newPage();
    mobilePage.setDefaultTimeout(20_000);
    mobilePage.on("pageerror", (error) => pageErrors.push(`mobile: ${error.message}`));
    const mobileCalls = await stubAgent(mobilePage, {
      onMessage: () =>
        jsonResponse(
          200,
          messageReply({
            message: "A walnut configuration with seven drawers.",
            proposal: DESK_PROPOSAL,
            preview: DESK_PREVIEW,
          }),
        ),
    });
    await openStudio(mobilePage, baseUrl);
    await mobilePage
      .getByRole("button", { name: "A walnut desk with seven drawers under PKR 170,000." })
      .click();
    equals("example brief fills the input without sending", mobileCalls.message.length, 0);
    equals(
      "example brief text is in the textarea",
      await mobilePage.getByLabel("Message to the design agent").inputValue(),
      "A walnut desk with seven drawers under PKR 170,000.",
    );
    await mobilePage.getByRole("button", { name: "Ask agent", exact: true }).click();
    await mobilePage.locator("[data-proposal-card]").waitFor();
    const mobileOverflow = await mobilePage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    check(
      "mobile viewport has no horizontal overflow with the proposal card",
      mobileOverflow.scrollWidth <= mobileOverflow.clientWidth + 1,
      JSON.stringify(mobileOverflow),
    );
    await mobilePage.getByRole("button", { name: "Apply configuration" }).click();
    await waitForTotal(mobilePage, 16_200_000);
    equals("mobile apply updates the estimate", await priceTotal(mobilePage), "PKR 162,000");
    await mobileContext.close();

    check("all pages had no uncaught errors", pageErrors.length === 0, pageErrors.join("; "));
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
