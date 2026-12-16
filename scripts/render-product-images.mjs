/**
 * Render the seeded product illustrations to PNG so they can be hosted on ImgBB.
 *
 * Run: pnpm images:render
 *
 * Uses the locally installed Chrome (set CHROME_PATH to override) via
 * playwright-core. SVGs stay the source of truth in the web app's public
 * folder; this only produces the 1600x1200 raster copies that ImgBB accepts.
 */

import { mkdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const svgDir = join(repoRoot, "apps", "web", "public", "fallback");
const outDir = join(repoRoot, "assets", "product-images");

const products = [
  { slug: "executive-desk", svg: "executive-desk.svg" },
  { slug: "lahore-lounge-chair", svg: "lounge-chair.svg" },
  { slug: "multan-side-table", svg: "side-table.svg" },
];

const WIDTH = 1600;
const HEIGHT = 1200;
// Slight crop gives the piece more presence than the flat 800x600 plate.
const PLATE_SCALE = 1.15;
// All three illustrations draw the object between y=250 and y=528, so its
// centre sits at 65% of the plate. Centring on that point balances the frame.
const FOCUS_Y = 0.65;

const chromeCandidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

async function findChrome() {
  for (const candidate of chromeCandidates) {
    try {
      await stat(candidate);
      return candidate;
    } catch {
      // Try the next known install location.
    }
  }
  throw new Error("No Chrome found. Set CHROME_PATH to a Chrome or Edge executable and run again.");
}

async function main() {
  const executablePath = await findChrome();
  await mkdir(outDir, { recursive: true });

  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });

    for (const product of products) {
      const source = await readFile(join(svgDir, product.svg), "utf8");
      // The cards and the page show the name; baked-in text looks like a stamp
      // once the plate is rasterised, so drop it from the hosted image.
      const svg = source.replace(/<text\b[^>]*>[\s\S]*?<\/text>/g, "");
      const dataUri = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
      const plateWidth = Math.round(WIDTH * PLATE_SCALE);
      const plateHeight = Math.round(HEIGHT * PLATE_SCALE);

      await page.setContent(
        `<!doctype html>
         <html>
           <body style="margin:0;overflow:hidden;background:#f7f3ee">
             <div style="position:absolute;left:50%;top:50%;width:${plateWidth}px;height:${plateHeight}px;transform:translate(-50%, -${FOCUS_Y * 100}%)">
               <img src="${dataUri}" alt="" style="display:block;width:100%;height:100%" />
             </div>
           </body>
         </html>`,
        { waitUntil: "load" },
      );

      const target = join(outDir, `${product.slug}.png`);
      await page.screenshot({
        path: target,
        type: "png",
        clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
      });
      const { size } = await stat(target);
      console.log(
        `  rendered ${product.slug}.png  ${WIDTH}x${HEIGHT}  ${Math.round(size / 1024)} KB`,
      );
    }
  } finally {
    await browser.close();
  }

  console.log(`\nProduct images are in ${outDir}`);
  console.log("Next: pnpm images:upload (requires IMGBB_API_KEY in .env.local)");
}

try {
  await main();
} catch (error) {
  console.error("render-product-images failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
