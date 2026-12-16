# FurniGrid — 3D Asset Plan

**Version:** 1.0
**Status:** Highest-risk workstream; execute on Days 1–2 and 6–7
**Source of truth:** [`FurniGrid_SRS.md`](../FurniGrid_SRS.md) (v1.1, §7)

---

## 1. What the MVP Must Prove

The configurator is not a spinning showcase. At least **two** properties must visibly change the model, driven by real option data:

1. **Material/finish** — e.g. Sheesham → walnut → oak, applied to the correct mesh/material.
2. **A structural or dimensional property** — e.g. leg style, drawer storage, or a width variant that actually exists in the asset.

If the chosen model cannot represent a property, that property must **not** be exposed as configurable. This is a hard SRS requirement.

**No Blender.** The asset is downloaded, inspected, optimized with free CLI tooling, and integrated as-is. Minor transforms (scale, centering) may be applied programmatically at load time.

---

## 2. Candidate Sources

| Source | Typical license | Notes |
|---|---|---|
| [Poly Haven](https://polyhaven.com/models) | CC0 | Clean, optimized, no attribution required; small furniture selection |
| [Sketchfab](https://sketchfab.com) (filter: downloadable + CC0/CC-BY) | CC0 / CC-BY | Large selection; verify each model's license on its page |
| [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) | Varies per model | Excellent for pipeline testing; limited furniture |
| [Quaternius](https://quaternius.com) | CC0 | Low-poly furniture packs; style may be too game-like |
| Google Poly archive mirrors | CC-BY | Availability is inconsistent; verify |

**Reject** anything with: no license, "non-commercial only" ambiguity, NC/ND terms that conflict with an evaluation build, paid download, or watermarked preview.

Record every candidate in §4 even if rejected — it shows diligence.

---

## 3. Selection Scorecard

Score each candidate 1–5. Choose the highest total that passes the hard gates.

| Criterion | Weight | Hard gate |
|---|---|---|
| Separate mesh/material slots for finish + one structural option | 3 | **Yes** |
| Clear license permitting evaluation use (CC0 preferred) | 3 | **Yes** |
| Reasonable file size after optimization (< 5 MB, ideally < 2 MB) | 2 | Yes for mobile |
| Realistic style matching the FurniGrid visual language | 2 | No |
| Clean topology, sane scale, no baked lighting | 2 | No |
| Texture resolution ≤ 2K and compressible | 1 | No |
| Author/source page still available | 1 | Yes |

### Recommended target

A wooden desk with:
- separate **top** mesh (finish material),
- separate **legs** mesh or material slot,
- ideally a **drawer** node that can be shown/hidden,
- neutral PBR materials that accept color/roughness overrides.

If only materials are separable, expose finish + one color-based component and drop the structural option from the MVP rather than faking it.

---

## 4. License Record Template

Store this in `ProductAsset.metadata` and mirror it in the table below.

```json
{
  "license": "CC-BY-4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "author": "Author Name",
  "sourceUrl": "https://example.com/model/desk",
  "downloadedAt": "2026-12-16",
  "originalFilename": "desk.glb",
  "modifications": "Scaled to 1 unit = 1 m, removed unused cameras, compressed textures to WebP",
  "attributionRequired": true,
  "attributionText": "\"Desk\" by Author Name, licensed CC-BY-4.0"
}
```

### Candidate log (filled 16 Dec 2026)

| Candidate | Source | License | Size | Separable parts | Decision |
|---|---|---|---|---|---|
| Zsky Executive Desk | [Poly Pizza](https://poly.pizza/m/maMILE0taC) | CC-BY 3.0 | 98 KB → 70 KB | Body + 7 drawer meshes; wood + metal materials | **Chosen (hero)** |
| Quaternius Desk | [Poly Pizza](https://poly.pizza/m/V86Go2rlnq) | CC0 | 136 KB → 134 KB | Body + 4 drawer meshes; `Wood` + `DarkWood` | Backup |
| Poly Haven `SchoolDesk_01` | [Poly Haven](https://polyhaven.com/a/SchoolDesk_01) | CC0 | 2.7 KB glTF + textures | 1 mesh, 1 material (photogrammetry) | Reject — no bindings |
| Poly Haven `metal_office_desk` | [Poly Haven](https://polyhaven.com/a/metal_office_desk) | CC0 | 13.5 KB glTF + textures | 9 meshes, 1 baked material | Reject — single texture atlas, industrial style |
| Poly Haven `WoodenTable_01` | [Poly Haven](https://polyhaven.com/a/WoodenTable_01) | CC0 | 2.7 KB glTF + textures | 1 mesh, 1 material | Reject — no bindings |

Local evidence lives in `assets/source/<candidate>/` (`source.json`, `inspection.txt`, optimized GLB).

### Day 1 inspection results

**Chosen: Zsky Executive Desk (CC-BY 3.0).**

| Property | Result |
|---|---|
| Source | https://poly.pizza/m/maMILE0taC |
| License | CC-BY 3.0 — attribution required |
| Attribution | "Executive Desk" by Zsky, licensed CC-BY 3.0, via Poly Pizza (modified: deduplicated, pruned) |
| Downloaded | 16 Dec 2026 |
| Original / optimized | 97.5 KB → 69.8 KB |
| World bounds | 2.05 m × 0.875 m × 1.08 m (x × y × z) |
| Origin | Floor-centered; `y` min ≈ −0.022 m (apply a small floor offset) |
| Mesh nodes | `ExecutiveDesk1`, `Drawer1_ExecutiveDesk1` … `Drawer7_ExecutiveDesk1` |
| Materials (optimized) | `WoodExecutiveDesk1`, `Wood1Drawer6_ExecutiveDesk1`, `Metal1Drawer6_ExecutiveDesk1` |
| Textures | None (flat PBR colors) — material overrides are safe and cheap |
| Vertices | 2,160 uploaded (3,468 rendered) |
| Animations | None |

**Important:** after `dedup`, the wood tone is split across **two** materials (`WoodExecutiveDesk1` for the body and most drawers, `Wood1Drawer6_ExecutiveDesk1` for one drawer). Any finish override must update both, or one drawer will keep the old colour.

**Backup: Quaternius Desk (CC0).** 1.82 m × 0.92 m × 0.85 m, 4 drawer nodes (`Desk_Drawer1..4`), materials `Wood` and `DarkWood`, 134 KB, no attribution required. Use if the Zsky model renders poorly or its CC-BY attribution becomes inconvenient.

**Rejected models and why:** the Poly Haven candidates are photogrammetry scans with one merged mesh and one baked material. `metal_office_desk` has separable drawer meshes but a single baked texture atlas, so finish changes would tint grime rather than wood, and its industrial style conflicts with the warm brand direction. Structural separation was the deciding factor, not download popularity.

---

## 5. Binding Inspection Procedure

Run before writing any configurator code.

```bash
# 1. Inspect structure, meshes, materials, textures
npx @gltf-transform/cli inspect public/models/candidate.glb

# 2. List node and material names (script or inspect output)
npx @gltf-transform/cli inspect public/models/candidate.glb --format md > inspection.md
```

Checklist:

- [ ] Node names are meaningful (`Desk_Top`, `Legs`, `Drawer`) or can be mapped reliably.
- [ ] Materials are separate where needed (`Wood_Top`, `Metal_Legs`).
- [ ] No baked lighting or shadows that fight the scene lights.
- [ ] Scale is sane: desk ≈ 1.2–1.8 m wide after import.
- [ ] Origin/pivot is at the floor center (or correct it in code).
- [ ] Forward axis is consistent (Y-up, facing +Z).
- [ ] No animation clips required for the MVP.
- [ ] Texture sizes and formats are known.

Write the resulting map into §7 and into `ModelBinding` rows.

---

## 6. Optimization Pipeline

Free tooling only: `@gltf-transform/cli`, `sharp` (via gltf-transform), and `draco3d`/`meshopt` encoders.

```bash
# Deduplicate, prune, weld, simplify lightly, compress
npx @gltf-transform/cli optimize candidate.glb desk.glb \
  --compress meshopt \
  --texture-compress webp \
  --texture-size 1024

# Optional: explicit Draco (better compression, slower decode)
npx @gltf-transform/cli draco desk.glb desk-draco.glb
```

Targets:

| Metric | Target |
|---|---|
| File size | < 2 MB ideal, < 5 MB max |
| Triangles | < 100k |
| Textures | ≤ 1024–2048 px, WebP/KTX2 |
| Draw calls | < 20 |
| Load time (4G) | < 3 s |

Notes:

- Meshopt decoding needs the decoder in the R3F loader; configure `useGLTF` with the meshopt decoder.
- Draco requires a decoder path; both add complexity. Prefer meshopt unless size demands Draco.
- Keep the original download in `assets/source/` (git-ignored) and commit only the optimized file plus license metadata.
- Ship a stable filename (`executive-desk.glb`) and bump the path when the model changes; the file is small enough that a hashed name is unnecessary.

---

## 7. Binding Map — Zsky Executive Desk

Verified against `assets/source/zsky_executive_desk/desk.optimized.glb`.

| Option group | Option key | Target | Technique |
|---|---|---|---|
| finish | sheesham | `WoodExecutiveDesk1` **and** `Wood1Drawer6_ExecutiveDesk1` | baseColor/roughness override |
| finish | walnut | same two wood materials | baseColor/roughness override |
| finish | oak | same two wood materials | baseColor/roughness override |
| finish | black | same two wood materials | baseColor/roughness override |
| hardware | brass | `Metal1Drawer6_ExecutiveDesk1` | baseColor + metallic/roughness override |
| hardware | black | `Metal1Drawer6_ExecutiveDesk1` | baseColor + metallic/roughness override |
| hardware | steel | `Metal1Drawer6_ExecutiveDesk1` | baseColor + metallic/roughness override |
| storage | seven_drawers | all `Drawer1..7_ExecutiveDesk1` visible | visibility toggle |
| storage | three_drawers | show `Drawer1`, `Drawer2`, `Drawer3`; hide `4–7` | visibility toggle (only if it reads as open shelving) |
| dimensions | width option | not supported by this asset | do **not** expose a width option in the MVP |

Rules:

- All nine options are genuinely representable: wood tone, metal hardware tone, and drawer visibility. That satisfies the "two visible properties" requirement with a margin.
- Drawer count is **not** confirmed as a good UX until rendered. If hiding drawers leaves implausible cavities, drop `storage` and ship `finish` + `hardware` (still two independent visual properties).
- Both wood materials must be updated together; missing `Wood1Drawer6_ExecutiveDesk1` is the easiest invisible bug in this asset.
- Material overrides are applied to cloned materials, not shared ones, to avoid cross-instance leaks.
- The `storage` option must not imply a structural change the mesh cannot show. If the fit is wrong, remove it from the catalogue rather than faking it.

### Scale and framing

- Model is authored at centimetre scale with node scale 100; world size is already ~2.05 m wide. Do **not** apply an extra 0.01 scale.
- Apply `position.y += 0.022` (or compute the bbox min) so the desk sits exactly on the floor.
- Default camera: slight three-quarter front view, framed to the 2.05 m width, target around y ≈ 0.55 m.

### Fallback image

- One static render of the desk as the default finish, hosted on ImgBB.
- Local placeholder at `apps/web/public/fallback/executive-desk.svg` until the ImgBB upload exists.

---

## 8. R3F Integration

```tsx
// components/studio/DeskModel.tsx  (client-only, lazy-loaded)
const { scene } = useGLTF("/models/executive-desk.glb");

const DRAWER_NODES = [
  "Drawer1_ExecutiveDesk1",
  "Drawer2_ExecutiveDesk1",
  "Drawer3_ExecutiveDesk1",
  "Drawer4_ExecutiveDesk1",
  "Drawer5_ExecutiveDesk1",
  "Drawer6_ExecutiveDesk1",
  "Drawer7_ExecutiveDesk1",
] as const;

const nodes = useMemo(() => {
  const map: Record<string, THREE.Object3D> = {};
  scene.traverse((o) => { if (o.name) map[o.name] = o; });
  return map;
}, [scene]);

// visibility: three drawers keeps 1–3; seven drawers shows all 7
useEffect(() => {
  const visibleCount = selections.storage === "seven_drawers" ? 7 : 3;
  DRAWER_NODES.forEach((name, index) => {
    const node = nodes[name];
    if (node) node.visible = index < visibleCount;
  });
}, [selections.storage, nodes]);

// finish: BOTH wood materials must change, on clones only
const WOOD_MATERIALS = new Set(["WoodExecutiveDesk1", "Wood1Drawer6_ExecutiveDesk1"]);

useEffect(() => {
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const next = materials.map((material) => {
      if (!WOOD_MATERIALS.has(material.name)) return material;
      const clone = material.clone();
      clone.color.set(FINISH_COLORS[selections.finish]);
      return clone;
    });
    object.material = Array.isArray(object.material) ? next : next[0];
  });
}, [scene, selections.finish]);
```

Dispose replaced material clones in the effect cleanup; otherwise each toggle leaks GPU memory.

Integration requirements:

- `dynamic(() => import(...), { ssr: false })` — never render WebGL on the server.
- Preload only on the studio route, not the homepage.
- `<Suspense>` with a skeleton; `onError` sets the fallback state.
- `Canvas` with `dpr={[1, 1.75]}`, `shadows` only if performance allows.
- OrbitControls with min/max distance, damping, and a reset button.
- Dispose cloned materials on unmount.

---

## 9. Fallback Image

- One static product image per configurable product, hosted on ImgBB.
- Also commit a small local placeholder (`public/fallback/*.svg`) in case ImgBB fails.
- The fallback shows the selected options as text chips and the PKR estimate, so the task is still completable.
- Trigger fallback when: WebGL unavailable, model 404/decode error, or the user disables 3D.

---

## 10. Risks and Responses

| Risk | Response |
|---|---|
| No free model has separable parts | Choose a different model; if none, expose finish only and document the reduced scope |
| License unclear | Reject the asset; do not ship ambiguous licensing |
| Model too large for mobile | Optimize harder, drop textures to 512, simplify geometry |
| Pivot/scale wrong | Correct in code with a documented wrapper transform |
| CDN cache serves stale model | Hash filenames |
| Meshopt/Draco decode issues | Fall back to uncompressed GLB; size is secondary to reliability |
| Time lost on model hunting | Timebox to 1.5 days; use the backup candidate |

---

## 11. Checklist

- [ ] Two or more candidates downloaded and logged with licenses.
- [ ] One candidate chosen and recorded in `ProductAsset.metadata`.
- [ ] Binding inspection completed and mapped.
- [ ] Optimized GLB committed under `apps/web/public/models/`.
- [ ] Options without real bindings removed from the seed.
- [ ] Viewer supports orbit, zoom, reset, loading, and error states.
- [ ] Fallback image works with ImgBB disabled.
- [ ] Attribution shown if the license requires it.
- [ ] Mobile FPS ≥ 30 on the test device.
