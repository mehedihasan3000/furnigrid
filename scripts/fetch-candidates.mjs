// Day 1 asset sourcing: download CC0 furniture candidates from Poly Haven.
// Usage: node scripts/fetch-candidates.mjs [resolution]
// Writes assets/source/<Name>/ plus a source.json record for each candidate.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const CANDIDATES = ["SchoolDesk_01", "metal_office_desk", "WoodenTable_01"];
const RES = process.argv[2] ?? "1k";
const ROOT = "assets/source";

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return res.json();
}

async function download(url, target) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return bytes.length;
}

for (const name of CANDIDATES) {
  const info = await getJson(`https://api.polyhaven.com/info/${name}`);
  const files = await getJson(`https://api.polyhaven.com/files/${name}`);
  const entry = files?.gltf?.[RES]?.gltf;
  if (!entry) throw new Error(`No gltf ${RES} entry for ${name}`);

  const dir = join(ROOT, name);
  await mkdir(dir, { recursive: true });

  const gltfFile = new URL(entry.url).pathname.split("/").pop();
  const gltfPath = join(dir, gltfFile);
  const gltfBytes = await download(entry.url, gltfPath);

  const includes = {};
  for (const [rel, meta] of Object.entries(entry.include ?? {})) {
    const bytes = await download(meta.url, join(dir, rel));
    includes[rel] = { bytes, md5: meta.md5 };
  }

  const record = {
    name,
    displayName: info.name,
    authors: Object.keys(info.authors ?? {}),
    categories: info.categories ?? [],
    tags: info.tags ?? [],
    dimensionsMm: info.dimensions ?? null,
    polycount: info.polycount ?? null,
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceUrl: `https://polyhaven.com/a/${name}`,
    apiInfo: `https://api.polyhaven.com/info/${name}`,
    resolution: RES,
    gltfFile,
    gltfBytes,
    includes,
    downloadedAt: new Date().toISOString(),
  };
  await writeFile(join(dir, "source.json"), JSON.stringify(record, null, 2));
  console.log(
    `ok ${name}: ${gltfFile} (${gltfBytes} B) + ${Object.keys(includes).length} includes`,
  );
}
