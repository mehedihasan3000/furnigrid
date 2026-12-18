# FurniGrid — UI/UX Plan

**Version:** 1.0
**Status:** Design baseline derived from `ui-ux/Furniture_related_web_app_homepage.jpeg`
**Source of truth:** [`FurniGrid_SRS.md`](../FurniGrid_SRS.md) (v1.1, §8)

---

## 1. Design Intent

FurniGrid should feel like a **warm, editorial furniture studio** that happens to be interactive — not a generic SaaS dashboard and not a game. The reference image supplies the mood: cream canvas, oversized serif/grotesque headline, a hero product with material swatches, soft cards, and a dark footer.

Adaptation rules:

- Keep the warmth, typography scale, whitespace, and swatch interactions.
- Remove marketplace signals: no seller cards, cart, ratings, AR badges, or "1,200+ customers".
- Replace commerce CTAs with **customize**, **preview in 3D**, and **request a quote**.
- Everything shown must be real demo content or clearly labelled as illustrative.

---

## 2. Page Map

| Route | Purpose | Priority |
|---|---|---|
| `/` | Homepage: hero, value, categories, featured, how it works, agent intro, CTA | P0 |
| `/collections` | All published products | P0 |
| `/products/[slug]` | Product detail, gallery, "from" price, start customizing | P0 |
| `/studio/[slug]` | 3D configurator + option panel + price summary | P0 |
| `/sign-in`, `/sign-up` | Auth | P0 |
| `/account/designs` | Saved designs | P0 |
| `/account/designs/[id]` | Reopen a saved design | P0 |
| `/account/quotes` | Quote list and status | P0 |
| `/account/quotes/[id]` | Quote detail | P0 |
| `/admin` | Dashboard summary | P0 |
| `/admin/products` | Product list/edit | P0 |
| `/admin/quotes` | Quote triage | P0 |
| `/shared/[token]` | Read-only shared design | P1 |

Navigation: `Collections · 3D Studio · How it works · Design agent` + `Sign in` + `Start designing`.

---

## 3. Homepage — Section by Section

| # | Section | Content | Reference mapping |
|---|---|---|---|
| 1 | Header | Wordmark, 4 links, sign-in, pill CTA "Start designing" | Top bar of reference |
| 2 | Hero | H1 (2 lines), 1-sentence subcopy, primary CTA "Customize in 3D", secondary "Explore collection", material swatch card, "from PKR 120,000", capability chips | Hero product + swatches |
| 3 | Value cards | 3 cards: Explore the collection / Customize in 3D / Design with the agent | Three cards under hero |
| 4 | Categories | Desks, Chairs, Storage, Tables — only those with published products | Category tiles |
| 5 | Featured pieces | 3–4 product cards with "View in 3D" / "Customize" | Featured grid |
| 6 | How it works | 3 steps: Choose → Customize → Request a quote | Three-step band |
| 7 | Studio teaser | Lazy interactive vignette of the hero desk with reset/orbit/zoom | Configurator teaser |
| 8 | Agent intro | Split layout: example prompt → validated proposal card with "Apply" | New; matches agent UX |
| 9 | Craft story | Sheesham/walnut materials, local craft, PKR transparency | Editorial band |
| 10 | Assurance | Demo-safe claims: "Free to explore", "No payment required", "Estimates in PKR" | Trust row |
| 11 | Final CTA | "Design a desk that fits your room" | Closing CTA |
| 12 | Footer | Dark, 4 columns, license/attribution note for the 3D asset | Dark footer |

Hero rules:

- First paint uses a static ImgBB image, not WebGL.
- The 3D bundle loads only when the user clicks "Customize in 3D" or scrolls to §7.
- No fabricated ratings, counts, awards, or testimonials.

---

## 4. Design Tokens

### 4.1 Color

| Token | Hex | Use |
|---|---|---|
| `--canvas` | `#F6F1E8` | Page background |
| `--surface` | `#FFFDF9` | Cards |
| `--stone` | `#E7DFD2` | Borders, muted blocks |
| `--ink` | `#1C1A17` | Primary text |
| `--ink-muted` | `#6B6459` | Secondary text |
| `--terracotta` | `#C0562F` | Primary action |
| `--terracotta-hover` | `#A64726` | Hover |
| `--forest` | `#24443A` | AI/secondary accent |
| `--bronze` | `#A97B4F` | Detail/accent |
| `--danger` | `#B3261E` | Errors |
| `--success` | `#2E6B4F` | Confirmations |
| `--focus` | `#1F5FAF` | Focus ring |

Contrast: body text on canvas ≥ 7:1; CTA text on terracotta ≥ 4.5:1 (verify).

### 4.2 Type

| Role | Family | Size / line-height | Weight |
|---|---|---|---|
| Display | Grotesque/serif display (e.g. Fraunces or Instrument Serif) | clamp(2.5rem, 6vw, 5rem) / 1.02 | 500–600 |
| H2 | Same as display | clamp(1.8rem, 3.2vw, 2.75rem) / 1.1 | 500 |
| H3 | UI sans | 1.25rem / 1.3 | 600 |
| Body | UI sans (e.g. Inter) | 1rem / 1.6 | 400 |
| Small | UI sans | 0.875rem / 1.45 | 400 |
| Label | UI sans, tracking 0.08em | 0.75rem / 1.2 | 600 |

Load fonts with `next/font`; subset Latin; no render-blocking third-party CSS.

### 4.3 Space, radius, elevation

| Token | Value |
|---|---|
| Space scale | 4, 8, 12, 16, 24, 32, 48, 64, 96 px |
| Radius | 12 px cards, 999 px pills, 8 px inputs |
| Shadow | `0 1px 2px rgba(28,26,23,.06), 0 12px 32px rgba(28,26,23,.08)` |
| Container | 1200 px max, 24 px gutters |
| Section padding | 64 px mobile / 96 px desktop |

---

## 5. Component Inventory

| Component | Notes |
|---|---|
| `SiteHeader` | Sticky, translucent on scroll, mobile drawer |
| `Hero` | Text + media split; static image first |
| `MaterialSwatchCard` | Swatch buttons with `aria-pressed` |
| `ValueCard` | Icon, title, one line |
| `CategoryTile` | Image + label, real counts only |
| `ProductCard` | Image, name, "from PKR", one CTA |
| `StepsBand` | 3 numbered steps |
| `StudioTeaser` | Lazy R3F canvas, reset control |
| `AgentProposalCard` | Proposal summary, price, "Preview in studio", "Dismiss" |
| `PriceSummary` | Breakdown, total, "Estimate" label |
| `OptionPanel` | Groups, radio/swatch controls, inline violations |
| `ModelViewer` | Canvas, controls, loading/error/fallback |
| `QuoteForm` | Name, phone, city, notes; server-validated |
| `StatusBadge` | Quote/design states |
| `Toast` | Non-blocking confirmations |
| `EmptyState`, `ErrorState`, `Skeleton` | Shared states |
| `ColdStartNotice` | "Waking the studio…" with retry |

---

## 6. Configurator Layout

### Desktop (≥1024 px)

```text
┌──────────────────────────────────────────────────────────┐
│ Header                                                    │
├───────────────┬──────────────────────────┬───────────────┤
│ Option panel  │      3D viewport         │ Price summary │
│ (320 px)      │  (flex, orbit/zoom)      │ (300 px)      │
│ groups        │  reset · fullscreen      │ breakdown     │
│ swatches      │  loading/fallback        │ total         │
│ violations    │                          │ Save / Quote  │
└───────────────┴──────────────────────────┴───────────────┘
```

### Mobile (<768 px)

- Viewport pinned to the top (≈45vh), options scroll beneath.
- Sticky bottom bar: total + "Save" + "Quote".
- Swatches become a horizontal scroll row.
- Agent opens as a full-height sheet.

Interaction rules:

- Changing an option updates the model immediately; the price shows a subtle pending state until the server confirms.
- Invalid choices are disabled with a reason on focus/hover, not just on submit.
- "Reset camera" is always visible; "Reset options" requires confirmation.
- The agent proposal never overwrites current selections without an explicit "Apply".

---

## 7. Motion

| Element | Motion | Duration/easing |
|---|---|---|
| Page enter | Fade + 8 px rise | 300 ms, `cubic-bezier(.2,.7,.2,1)` |
| Cards | Stagger 40 ms | 250 ms |
| Swatch select | Scale 1 → 1.04 → 1 | 160 ms |
| Price change | Number fade/slide | 180 ms |
| Agent proposal | Slide up + fade | 260 ms |
| Model load | Skeleton → crossfade | 400 ms |
| Modal/sheet | Spring, no bounce > 4% | 280 ms |

Reduced motion: `prefers-reduced-motion: reduce` disables transforms, parallax, stagger, and auto-rotation. State changes remain instant and visible.

Never auto-rotate the product for more than ~2 s, and stop on interaction.

**Implemented (Day 17):** the durations above live in `apps/web/app/globals.css` as `.motion-page`, `.motion-card` (`--stagger`), `.motion-swatch`, `.motion-price`, `.motion-proposal`, `.motion-panel`, `.motion-viewer` and `.motion-hover-lift`; `apps/web/app/template.tsx` applies the page enter per navigation. Animations use `backwards` fill so content is visible by default and no transform lingers after the intro. Under `prefers-reduced-motion: reduce` every motion utility is `animation: none; transform: none`, all animation/transition durations are ~0 ms, delays are 0 ms and `scroll-behavior` is `auto`. The 3D viewer never auto-rotates; it renders on demand and stops drawing when idle.

---

## 8. Accessibility

- [ ] All interactive elements reachable by keyboard; visible focus ring (`--focus`).
- [ ] Swatches are real radio inputs or buttons with `aria-pressed`.
- [ ] 3D canvas has a text alternative and a "Use 2D view" toggle.
- [ ] Color is never the only signal (violations include text).
- [ ] Form errors are linked with `aria-describedby` and announced.
- [ ] Headings follow one `h1` per page and a logical order.
- [ ] Contrast meets WCAG 2.1 AA.
- [ ] Touch targets ≥ 44×44 px.
- [ ] Reduced motion respected globally.
- [ ] Price changes are announced politely (`aria-live="polite"`).

---

## 9. States

| State | Where | Design |
|---|---|---|
| Loading | Catalogue, studio, quotes | Skeletons matching final layout |
| Cold start | Any API call > 2 s | Inline notice + retry; never a spinner-only screen |
| Empty | Designs, quotes, catalogue filter | Short copy + primary action |
| Error | Any fetch/mutation | Message, retry, request ID for support |
| Invalid config | Option panel | Inline reason + disabled control |
| 3D failure | Studio | Fallback image + option chips + price |
| Agent unavailable | Agent panel | Explanatory note; manual flow unaffected |
| Rate limited | Agent/validate | Retry-after message |

---

## 10. Content Rules

- All prices are "estimates" and labelled as such.
- Use PKR with whole rupees: `PKR 162,000`.
- Material names should be locally credible: Sheesham, walnut, oak, matte white.
- No "best", "#1", "trusted by 10,000", fake reviews, or fake certifications.
- Demo accounts and seeded data are labelled as demo content.
- 3D asset attribution appears in the footer when the license requires it.

---

## 11. Responsive Breakpoints

| Breakpoint | Layout |
|---|---|
| < 480 | Single column, sticky action bar |
| 480–767 | Single column, larger type |
| 768–1023 | 2-column cards, stacked configurator |
| 1024–1279 | 3-column configurator |
| ≥ 1280 | 3-column, 1200 px container |

Test at 360, 390, 768, 1024, 1440 px. `pnpm ui:verify` (Playwright with real Chrome/Edge) checks those widths for horizontal overflow, one `h1`, ≥ 44×44 px touch targets, the motion system and reduced-motion behaviour, the mobile drawer, and the 3D viewer; its touch-target rule measures the wrapping label for checkboxes/radios and ignores `.sr-only` elements such as the skip link and visually hidden radio inputs.

---

## 12. Design Checklist

- [ ] Homepage matches the reference mood without marketplace/fake elements.
- [ ] Hero paints a static image before any WebGL.
- [ ] Tokens implemented in Tailwind theme; no ad-hoc hex values in components.
- [ ] Configurator usable at 360 px and keyboard-only.
- [ ] Reduced-motion and 2D fallback verified.
- [ ] Every state in §9 has a designed screen.
- [ ] Contrast and focus rings verified.
- [ ] PKR formatting consistent across UI.
