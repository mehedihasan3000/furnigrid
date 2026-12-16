// Structural inspection for a .gltf or .glb file.
// Usage: node scripts/inspect-model.mjs <path> [--json]
// Reports nodes, meshes, primitives, materials, textures, and the world-space
// bounding box derived from POSITION accessor min/max (approximate for skinned meshes).

import { readFile } from "node:fs/promises";

const file = process.argv[2];
const asJson = process.argv.includes("--json");
if (!file) {
  console.error("usage: node scripts/inspect-model.mjs <model.gltf|model.glb>");
  process.exit(1);
}

const buf = await readFile(file);
let json;
if (buf.subarray(0, 4).toString("ascii") === "glTF") {
  const chunkLength = buf.readUInt32LE(12);
  json = JSON.parse(buf.subarray(20, 20 + chunkLength).toString("utf8"));
} else {
  json = JSON.parse(buf.toString("utf8"));
}

const nodes = json.nodes ?? [];
const meshes = json.meshes ?? [];
const materials = (json.materials ?? []).map((m) => m.name ?? "(unnamed)");
const images = (json.images ?? []).map((i) => i.name ?? i.uri ?? "(embedded)");
const textures = (json.textures ?? []).length;

// node index -> children, parents
const parents = new Map();
nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parents.set(c, i)));

const meshNodes = nodes.map((n, i) => ({ i, ...n })).filter((n) => n.mesh !== undefined);

// approximate bounding box in mesh-local space
let min = [Infinity, Infinity, Infinity];
let max = [-Infinity, -Infinity, -Infinity];
let vertexCount = 0;
for (const mesh of meshes) {
  for (const prim of mesh.primitives ?? []) {
    const pos = prim.attributes?.POSITION;
    if (pos === undefined) continue;
    const acc = json.accessors?.[pos];
    if (acc?.min && acc?.max) {
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], acc.min[k]);
        max[k] = Math.max(max[k], acc.max[k]);
      }
    }
    vertexCount += acc?.count ?? 0;
  }
}
const size = min[0] === Infinity ? null : min.map((v, i) => +(max[i] - v).toFixed(3));

const report = {
  file,
  generator: json.asset?.generator ?? null,
  counts: {
    nodes: nodes.length,
    meshNodes: meshNodes.length,
    meshes: meshes.length,
    primitives: meshes.reduce((a, m) => a + (m.primitives?.length ?? 0), 0),
    materials: materials.length,
    images: images.length,
    textures,
    vertexCount,
  },
  sizeMetersApprox: size,
  meshNodes: meshNodes.map((n) => ({
    index: n.i,
    name: n.name ?? "(unnamed)",
    mesh: meshes[n.mesh]?.name ?? `mesh#${n.mesh}`,
    parent: parents.has(n.i) ? (nodes[parents.get(n.i)]?.name ?? `#${parents.get(n.i)}`) : null,
    materials: (meshes[n.mesh]?.primitives ?? []).map((p) =>
      p.material !== undefined ? materials[p.material] : null,
    ),
  })),
  allNodes: nodes.map((n, i) => ({
    i,
    name: n.name ?? "(unnamed)",
    mesh: n.mesh !== undefined ? (meshes[n.mesh]?.name ?? n.mesh) : undefined,
    children: n.children?.length ?? 0,
  })),
  materials,
  images,
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

console.log(`\n== ${file}`);
console.log(`generator: ${report.generator}`);
console.log(
  `nodes ${report.counts.nodes} (${report.counts.meshNodes} with mesh) | meshes ${report.counts.meshes} | primitives ${report.counts.primitives} | materials ${materials.length} | images ${images.length} | verts ${vertexCount}`,
);
console.log(`approx bbox size (m): ${size ? size.join(" x ") : "unknown"}`);
console.log(`\nmaterials: ${materials.join(", ") || "(none)"}`);
console.log(`images: ${images.join(", ") || "(none)"}`);
console.log("\nmesh nodes:");
for (const n of report.meshNodes) {
  console.log(
    `  [${n.index}] ${n.name}  mesh=${n.mesh}  parent=${n.parent ?? "-"}  materials=${n.materials.join("/")}`,
  );
}
const extra = report.allNodes.filter((n) => n.mesh === undefined && n.children > 0);
if (extra.length) {
  console.log("\ngroup nodes:");
  for (const n of extra) console.log(`  [${n.i}] ${n.name} (${n.children} children)`);
}
