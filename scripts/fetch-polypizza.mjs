// Fetch a Poly Pizza model's GLB by scraping its public model page.
// Usage: node scripts/fetch-polypizza.mjs <modelPageUrl> <outDir> <slug>
// Records source/license details sourced manually into assets/source/<slug>/source.json
// (Poly Pizza pages are JS-rendered; the GLB link appears in the twitter:player meta tag.)

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [pageUrl, outDir, slug] = process.argv.slice(2);
if (!pageUrl || !outDir || !slug) {
  console.error("usage: node scripts/fetch-polypizza.mjs <pageUrl> <outDir> <slug>");
  process.exit(1);
}

const html = await (await fetch(pageUrl)).text();
const match = html.match(/https:\/\/static\.poly\.pizza\/[a-f0-9-]+\.glb/);
if (!match) throw new Error("No GLB link found on page");
const glbUrl = match[0];

const title = html.match(/<title[^>]*>([^<]+)<\/title>/)?.[1] ?? slug;
const res = await fetch(glbUrl);
if (!res.ok) throw new Error(`GET ${glbUrl} -> ${res.status}`);
const bytes = Buffer.from(await res.arrayBuffer());

await mkdir(outDir, { recursive: true });
const file = join(outDir, `${slug}.glb`);
await writeFile(file, bytes);
await writeFile(
  join(outDir, "source.json"),
  JSON.stringify(
    { slug, title, pageUrl, glbUrl, bytes: bytes.length, downloadedAt: new Date().toISOString() },
    null,
    2,
  ),
);
console.log(`ok ${slug}: ${bytes.length} B -> ${file}`);
