import { formatPkr } from "@furnigrid/contracts";
import type { Metadata } from "next";
import Link from "next/link";

import { ProductCard } from "@/components/product-card";
import { RefreshButton } from "@/components/refresh-button";
import { categoryTiles, fetchCatalogue } from "@/lib/catalogue";

export const metadata: Metadata = {
  title: "Furniture you can see before you commit",
  description:
    "Browse seeded furniture, read exact PKR starting estimates, and follow a quote-first workflow. Built for Pakistan, priced by the server.",
};

// The catalogue is read per request so the page never depends on build-time
// API availability and always reflects the seeded database.
export const dynamic = "force-dynamic";

const finishes = [
  { name: "Sheesham", color: "#8a5a33" },
  { name: "Walnut", color: "#5b3a26" },
  { name: "Oak", color: "#b98a55" },
  { name: "Matte black", color: "#2a2724" },
] as const;

const values = [
  {
    title: "A real seeded catalogue",
    body: "Every piece below is read from PostgreSQL through the public API, with a whole-rupee PKR starting price.",
  },
  {
    title: "Pricing you can audit",
    body: "Money is stored as integer paisa. Base prices and option adjustments are added by the server, never guessed in the browser.",
  },
  {
    title: "Built for a quote",
    body: "No cart and no checkout. The workflow ends with a configuration sent to the studio for availability and final pricing.",
  },
] as const;

const steps = [
  {
    title: "Choose a piece",
    body: "Browse the seeded catalogue and pick the piece you want to take further.",
  },
  {
    title: "Customize the details",
    body: "Finish, hardware, and drawer count change the same 3D model you see - not only the label.",
  },
  {
    title: "Request a quote",
    body: "Send the configuration. The studio replies with availability and a final PKR price.",
  },
] as const;

const materials = [
  { name: "Sheesham", note: "Warm, dense, locally credible.", color: "#8a5a33" },
  { name: "Walnut", note: "Darker grain with a softer sheen.", color: "#5b3a26" },
  { name: "Oak", note: "Lighter tone for brighter rooms.", color: "#b98a55" },
  { name: "Matte black", note: "Painted look with low reflection.", color: "#2a2724" },
] as const;

const assurances = [
  "Free to explore",
  "No payment required",
  "Estimates in PKR",
  "Seeded demo content",
] as const;

export default async function HomePage() {
  // The homepage only needs the hero desk and three featured cards. Fetching
  // the full catalogue here would grow with the catalogue (SRS A§11.3).
  const catalogue = await fetchCatalogue({ limit: 3 });
  const products = catalogue.ok ? catalogue.products : [];
  const desk = products.find((product) => product.slug === "executive-desk");
  const categories = categoryTiles(products);
  const featured = products.slice(0, 3);

  return (
    <>
      <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:pb-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-terracotta-dark">
              Pakistan-first furniture studio
            </p>
            <h1 className="mt-5 font-display text-[clamp(2.4rem,4.4vw,3.6rem)] font-medium leading-[1.04] tracking-tight text-ink">
              See the piece.
              <br />
              Change the material.
              <br />
              <span className="text-terracotta">Know the price.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted">
              FurniGrid is a demo studio for made-to-order furniture. Choose a finish, hardware, and
              storage, watch the 3D model update, and get a PKR estimate you can turn into a quote.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/collections"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
              >
                Explore the collection
              </Link>
              <Link
                href="#how-it-works"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
              >
                How it works
              </Link>
            </div>

            {desk ? (
              <p className="mt-6 text-sm text-muted">
                Executive Desk from{" "}
                <span className="font-semibold text-ink">
                  {formatPkr(desk.basePrice.amountMinor)}
                </span>{" "}
                <span className="text-xs uppercase tracking-[0.14em] text-muted">estimate</span>
              </p>
            ) : null}

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
              <li>Integer-paisa pricing</li>
              <li>Real seeded 3D model</li>
              <li>Quote-first workflow</li>
            </ul>
          </div>

          <div
            className="motion-card group overflow-hidden rounded-[28px] border border-line bg-surface shadow-[0_1px_2px_rgba(28,26,23,0.05),0_24px_60px_rgba(28,26,23,0.08)]"
            style={{ animationDelay: "80ms" }}
          >
            <div className="overflow-hidden">
              <img
                src={desk?.imageUrl ?? "/fallback/executive-desk.svg"}
                alt="Executive desk with a walnut finish"
                width={1600}
                height={1200}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="aspect-[4/3] w-full bg-canvas object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
              />
            </div>
            <div className="border-t border-line p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-ink">Executive Desk</p>
                <span className="rounded-full bg-terracotta/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-terracotta-dark">
                  Seeded 3D asset
                </span>
              </div>

              <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                Material palette
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {finishes.map((finish) => (
                  <li
                    key={finish.name}
                    className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-xs text-ink"
                  >
                    <span
                      className="size-3 rounded-full border border-black/10"
                      style={{ backgroundColor: finish.color }}
                      aria-hidden
                    />
                    {finish.name}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Open the Executive Desk to switch finish, hardware, and drawers on the seeded 3D
                model.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Why FurniGrid" className="border-y border-line/80 bg-surface/70">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-16">
          <div className="grid gap-6 md:grid-cols-3">
            {values.map((value, index) => (
              <article
                key={value.title}
                className="motion-card motion-hover-lift rounded-2xl border border-line bg-surface p-6"
                style={{ animationDelay: `${index * 40}ms` }}
              >
                <span className="font-display text-2xl text-bronze">0{index + 1}</span>
                <h2 className="mt-3 text-base font-semibold text-ink">{value.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{value.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="categories-heading"
        className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
              Browse
            </p>
            <h2
              id="categories-heading"
              className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-4xl"
            >
              The seeded collection
            </h2>
          </div>
          <Link
            href="/collections"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline decoration-line decoration-2 underline-offset-4 transition-colors hover:decoration-terracotta"
          >
            View all pieces
          </Link>
        </div>

        {categories.length > 0 ? (
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((tile, index) => (
              <li
                key={tile.key}
                className="motion-card"
                style={{ animationDelay: `${Math.min(index, 5) * 40}ms` }}
              >
                <Link
                  href={`/collections?category=${tile.key}`}
                  className="motion-hover-lift group block overflow-hidden rounded-2xl border border-line bg-surface hover:border-bronze/70"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-line/40">
                    {tile.imageUrl ? (
                      <img
                        src={tile.imageUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width={1600}
                        height={1200}
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
                      />
                    ) : null}
                    <div className="absolute inset-0 bg-linear-to-t from-ink/55 via-ink/10 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
                      <p className="font-display text-2xl font-medium text-canvas">{tile.label}</p>
                      <p className="rounded-full bg-canvas/90 px-3 py-1 text-xs font-semibold text-ink">
                        {tile.count} {tile.count === 1 ? "piece" : "pieces"}
                      </p>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section
        aria-labelledby="featured-heading"
        className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 lg:pb-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
              Featured pieces
            </p>
            <h2
              id="featured-heading"
              className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-4xl"
            >
              Start with one of these
            </h2>
            <p className="mt-2 max-w-xl text-sm text-muted">
              Prices are starting estimates. Configured totals are calculated by the server in
              integer paisa and shown in whole rupees.
            </p>
          </div>
        </div>

        {!catalogue.ok ? (
          <div role="status" className="mt-8 rounded-2xl border border-line bg-surface p-6">
            <p className="font-medium text-ink">The catalogue is not loading.</p>
            <p className="mt-1 text-sm text-muted">
              {catalogue.message}
              {catalogue.requestId ? (
                <>
                  {" "}
                  Reference <code className="font-mono text-xs">{catalogue.requestId}</code>.
                </>
              ) : null}
            </p>
            <RefreshButton />
          </div>
        ) : featured.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-line bg-surface p-6">
            <p className="font-medium text-ink">No published pieces yet.</p>
            <p className="mt-1 text-sm text-muted">
              Run <code className="font-mono text-xs">pnpm db:seed</code> to load the demo
              catalogue.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} />
            ))}
          </div>
        )}

        <p className="mt-6 text-xs leading-relaxed text-muted">
          Each card opens the real piece with its options, live 3D preview, saved designs, and quote
          requests. Estimates stay in PKR and nothing is charged here.
        </p>
      </section>

      <section id="how-it-works" className="scroll-mt-24 bg-forest text-canvas">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-canvas/60">
            The workflow
          </p>
          <h2 className="mt-3 max-w-2xl font-display text-3xl font-medium tracking-tight sm:text-4xl">
            Choose it. Configure it. Ask for a quote.
          </h2>

          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="motion-card"
                style={{ animationDelay: `${index * 40}ms` }}
              >
                <span className="font-display text-3xl text-bronze-soft">0{index + 1}</span>
                <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-canvas/75">{step.body}</p>
              </li>
            ))}
          </ol>

          <p className="mt-10 max-w-2xl text-xs leading-relaxed text-canvas/60">
            Catalogue browsing, the 3D studio, saved designs, and quote requests are live now - and
            nothing is charged at any point.
          </p>
        </div>
      </section>

      <section
        aria-labelledby="materials-heading"
        className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-24"
      >
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
              Materials
            </p>
            <h2
              id="materials-heading"
              className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-4xl"
            >
              Materials we can actually show.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              The seeded desk is a real free-license model with named wood and metal materials. We
              only offer options the asset can represent: two wood materials, one metal material,
              and drawer visibility.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Prices start from a base and add named adjustments, so every rupee in the estimate can
              be traced back to a choice you made.
            </p>
          </div>

          <ul className="space-y-4">
            {materials.map((material, index) => (
              <li
                key={material.name}
                className="motion-card flex items-start gap-4 rounded-2xl border border-line bg-surface p-4"
                style={{ animationDelay: `${index * 40}ms` }}
              >
                <span
                  className="mt-0.5 size-6 shrink-0 rounded-full border border-black/10"
                  style={{ backgroundColor: material.color }}
                  aria-hidden
                />
                <div>
                  <p className="text-sm font-semibold text-ink">{material.name}</p>
                  <p className="mt-0.5 text-sm text-muted">{material.note}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-label="Assurances" className="border-y border-line/80 bg-surface/70">
        <ul className="mx-auto grid w-full max-w-6xl gap-3 px-4 py-8 text-sm text-muted sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {assurances.map((assurance) => (
            <li key={assurance} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-bronze" aria-hidden />
              {assurance}
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="rounded-[28px] border border-line bg-surface px-6 py-12 text-center sm:px-12">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
            No checkout, ever
          </p>
          <h2 className="mx-auto mt-4 max-w-2xl font-display text-3xl font-medium tracking-tight sm:text-4xl">
            Start with the catalogue.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Every piece is seeded, not scraped. What you see here is exactly what the API returns.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/collections"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Browse the collection
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-canvas px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
