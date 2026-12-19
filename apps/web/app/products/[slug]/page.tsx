import { formatPkr, uuidSchema } from "@furnigrid/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FinishSwatches, OptionGroups } from "@/components/option-groups";
import { ProductGallery } from "@/components/product-gallery";
import { RefreshButton } from "@/components/refresh-button";
import { ModelViewer } from "@/components/studio/model-viewer";
import { categoryLabel, fetchProduct } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

type ProductPageProps = {
  params: Promise<{ slug: string }>;
  /** `?design=<id>` reopens a saved design in the studio. */
  searchParams: Promise<{ design?: string }>;
};

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await fetchProduct(slug);

  if (!result.ok) {
    return {
      title: result.kind === "not_found" ? "Piece not found" : "Piece unavailable",
      robots: { index: false },
    };
  }

  const { product } = result;

  return {
    title: product.name,
    description: product.description,
    openGraph: {
      title: `${product.name} - FurniGrid`,
      description: product.description,
      images: product.imageUrl ? [{ url: product.imageUrl, alt: product.name }] : undefined,
    },
  };
}

export default async function ProductPage({ params, searchParams }: ProductPageProps) {
  const { slug } = await params;
  const { design } = await searchParams;
  const designId = design && uuidSchema.safeParse(design).success ? design : undefined;
  const result = await fetchProduct(slug);

  if (!result.ok && result.kind === "not_found") {
    notFound();
  }

  if (!result.ok) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Product
        </p>
        <h1 className="mt-3 font-display text-4xl font-medium tracking-tight">
          This piece is not loading.
        </h1>
        <div role="status" className="mt-8 max-w-xl rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-muted">
            {result.message}
            {result.requestId ? (
              <>
                {" "}
                Reference <code className="font-mono text-xs">{result.requestId}</code>.
              </>
            ) : null}
          </p>
          <RefreshButton label="Reload the piece" />
        </div>
      </div>
    );
  }

  const { product } = result;
  const finishGroup = product.optionGroups.find((group) => group.key === "finish");
  const configurable = product.optionGroups.length > 0;
  const includedOptions = product.optionGroups.reduce(
    (total, group) => total + group.options.length,
    0,
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link
              href="/collections"
              className="inline-flex min-h-11 min-w-11 items-center justify-center transition-colors hover:text-ink"
            >
              Collections
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link
              href={`/collections?category=${product.category}`}
              className="inline-flex min-h-11 min-w-11 items-center justify-center transition-colors hover:text-ink"
            >
              {categoryLabel(product.category)}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-ink">
            {product.name}
          </li>
        </ol>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14">
        <ProductGallery product={product} />

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
            {categoryLabel(product.category)}
          </p>
          <h1 className="mt-3 font-display text-4xl font-medium leading-tight tracking-tight sm:text-5xl">
            {product.name}
          </h1>

          <p className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-sm text-muted">From</span>
            <span className="text-3xl font-semibold tracking-tight text-ink">
              {formatPkr(product.basePrice.amountMinor)}
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              starting estimate
            </span>
          </p>

          <p className="mt-5 text-base leading-relaxed text-muted">{product.description}</p>

          {finishGroup ? (
            <div className="mt-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                {finishGroup.label}
              </p>
              <FinishSwatches group={finishGroup} />
            </div>
          ) : null}

          <div className="mt-8 flex flex-wrap gap-3">
            {configurable ? (
              <Link
                href="#configure"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
              >
                Start with the options
              </Link>
            ) : (
              <Link
                href={`/collections?category=${product.category}`}
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
              >
                Browse {categoryLabel(product.category).toLowerCase()}
              </Link>
            )}
            <Link
              href="/collections"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
            >
              All pieces
            </Link>
          </div>

          <dl className="mt-8 space-y-3 border-t border-line pt-6 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Configuration</dt>
              <dd className="text-right text-ink">
                {configurable ? `${product.optionGroups.length} option groups` : "Image only"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Choices</dt>
              <dd className="text-right text-ink">
                {configurable ? `${includedOptions} in total` : "No configurator"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Pricing</dt>
              <dd className="text-right text-ink">Server-calculated, integer paisa</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Currency</dt>
              <dd className="text-right text-ink">PKR, whole rupees</dd>
            </div>
          </dl>

          {product.model ? (
            <p className="mt-6 text-xs leading-relaxed text-muted">
              {product.model.attribution ??
                `${product.name} model, licensed ${product.model.license}.`}
            </p>
          ) : null}
        </div>
      </div>

      {product.model ? (
        <section
          id="preview"
          aria-labelledby="preview-heading"
          className="mt-16 scroll-mt-24 border-t border-line pt-12"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
                3D preview
              </p>
              <h2
                id="preview-heading"
                className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-4xl"
              >
                Look at it from every side.
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-muted">
              This is the real seeded 3D model, orbitable and zoomable. It loads only when you reach
              it, and falls back to the product image when WebGL is unavailable.
            </p>
          </div>

          <div className="mt-8">
            <ModelViewer
              productId={product.id}
              schemaVersion={product.schemaVersion}
              modelUrl={product.model.url}
              name={product.name}
              fallbackImageUrl={product.imageUrl ?? "/fallback/executive-desk.svg"}
              optionGroups={product.optionGroups}
              designId={designId}
            />
          </div>
        </section>
      ) : null}

      {configurable ? (
        <section
          id="configure"
          aria-labelledby="configure-heading"
          className="mt-16 scroll-mt-24 border-t border-line pt-12"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
                Configuration
              </p>
              <h2
                id="configure-heading"
                className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-4xl"
              >
                What you can change.
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-muted">
              Adjustments are the real option prices from the catalogue. The configured total is
              summed by the server, never in the browser.
            </p>
          </div>

          <div className="mt-8">
            <OptionGroups groups={product.optionGroups} />
          </div>

          <div className="mt-8 rounded-2xl border border-line bg-surface p-6">
            <p className="text-sm font-medium text-ink">Live PKR estimate.</p>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              Every option change re-checks the configuration with the server and returns an
              authoritative PKR breakdown and total in the preview above. You can save the
              configuration or send a quote request straight from the preview.
            </p>
            <p className="mt-4 text-xs text-muted">
              Base {formatPkr(product.basePrice.amountMinor)} plus option adjustments. Nothing is
              charged here.
            </p>
          </div>
        </section>
      ) : (
        <section aria-labelledby="image-only-heading" className="mt-16 border-t border-line pt-12">
          <h2
            id="image-only-heading"
            className="font-display text-3xl font-medium tracking-tight sm:text-4xl"
          >
            {product.model ? "A closer look, in 3D." : "An image-only piece."}
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
            {product.model
              ? "The free-license 3D model above can be orbited and zoomed, but this piece has no configurable options yet - so there is no total to build up and nothing to pay."
              : "This piece is a catalogue entry with a starting estimate and no 3D model, so there is nothing to configure yet - and nothing to pay."}
          </p>
          <Link
            href="/collections"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
          >
            Back to the collection
          </Link>
        </section>
      )}
    </div>
  );
}
