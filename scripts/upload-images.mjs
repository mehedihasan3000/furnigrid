/**
 * Upload the rendered product images to ImgBB and record the public URLs.
 *
 * Run: pnpm images:upload
 * Force a fresh upload: pnpm images:upload -- --force
 *
 * Reads assets/product-images/<slug>.png and writes
 * assets/product-images/imgbb.json. `pnpm db:seed` then prefers those hosted
 * URLs over the local SVG fallbacks, so the catalogue needs no manual edit.
 * The ImgBB delete URLs are never stored in the repo.
 */

import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const imageDir = join(repoRoot, "assets", "product-images");
const indexPath = join(imageDir, "imgbb.json");

const apiKey = process.env.IMGBB_API_KEY;
if (!apiKey) {
  console.error(
    "IMGBB_API_KEY is not set. Create a free key at https://api.imgbb.com/ and add it to .env.local.",
  );
  process.exit(1);
}

const force = process.argv.includes("--force");

async function loadIndex() {
  try {
    return JSON.parse(await readFile(indexPath, "utf8"));
  } catch {
    return {};
  }
}

async function upload(slug, bytes) {
  const form = new FormData();
  form.set("image", new Blob([bytes], { type: "image/png" }), `${slug}.png`);
  form.set("name", slug);

  const response = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(45_000),
  });

  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success || !body?.data?.url) {
    const detail = body?.error?.message ?? `HTTP ${response.status}`;
    throw new Error(`${slug}: ImgBB rejected the upload — ${detail}`);
  }

  return {
    url: body.data.url,
    displayUrl: body.data.display_url,
    width: body.data.width,
    height: body.data.height,
    size: body.data.size,
    uploadedAt: new Date().toISOString(),
  };
}

async function main() {
  const files = (await readdir(imageDir)).filter((name) => name.endsWith(".png"));
  if (files.length === 0) {
    console.error("No PNGs found. Run pnpm images:render first.");
    process.exit(1);
  }

  const index = await loadIndex();
  let uploaded = 0;

  for (const file of files) {
    const slug = file.replace(/\.png$/, "");
    if (index[slug]?.url && !force) {
      console.log(`  skip  ${slug} -> ${index[slug].url}`);
      continue;
    }

    const bytes = await readFile(join(imageDir, file));
    const entry = await upload(slug, bytes);
    index[slug] = entry;
    uploaded += 1;
    console.log(`  upload ${slug} -> ${entry.url} (${Math.round(bytes.length / 1024)} KB)`);

    // Persist after every success so a later failure never loses earlier URLs.
    await writeFile(indexPath, `${JSON.stringify(index, null, 2)}\n`);
  }

  await writeFile(indexPath, `${JSON.stringify(index, null, 2)}\n`);
  console.log(`\n${uploaded} uploaded, ${files.length - uploaded} already hosted.`);
  console.log(`Index: ${indexPath}`);
  console.log("Next: pnpm db:seed (the seed picks up the hosted URLs).");
}

try {
  await main();
} catch (error) {
  console.error("upload-images failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
