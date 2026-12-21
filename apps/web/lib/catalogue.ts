import {
  productDetailSchema,
  productListResponseSchema,
  type ProductDetail,
  type ProductSummary,
} from "@furnigrid/contracts";
import { cache } from "react";

/**
 * Server-side catalogue read. Public data needs no cookie, so the web server
 * talks to the API origin directly and the browser never sees that origin.
 */
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:4000";

export type CatalogueResult =
  | { ok: true; products: ProductSummary[]; nextCursor: string | null }
  | { ok: false; message: string; requestId: string | null };

export async function fetchCatalogue(
  params: { category?: string; limit?: number } = {},
): Promise<CatalogueResult> {
  const url = new URL("/api/v1/products", apiOrigin);
  if (params.category) url.searchParams.set("category", params.category);
  url.searchParams.set("limit", String(params.limit ?? 100));

  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }

    if (!response.ok) {
      const error = (body as { error?: { message?: string; requestId?: string } } | null)?.error;
      return {
        ok: false,
        message: error?.message ?? `The catalogue responded with status ${response.status}.`,
        requestId: error?.requestId ?? null,
      };
    }

    const parsed = productListResponseSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        message: "The catalogue returned an unexpected shape.",
        requestId: null,
      };
    }

    return { ok: true, products: parsed.data.data, nextCursor: parsed.data.nextCursor };
  } catch {
    return {
      ok: false,
      message:
        "The catalogue is not reachable yet. The API may be waking up - this page retries on its own once it answers.",
      requestId: null,
    };
  }
}

export type ProductResult =
  | { ok: true; product: ProductDetail }
  | { ok: false; kind: "not_found"; message: string }
  | { ok: false; kind: "error"; message: string; requestId: string | null };

/**
 * Product detail read. Wrapped in React's `cache` so `generateMetadata` and the
 * page share one request instead of fetching the same product twice.
 */
export const fetchProduct = cache(async (slug: string): Promise<ProductResult> => {
  const url = new URL(`/api/v1/products/${encodeURIComponent(slug)}`, apiOrigin);

  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }

    if (response.status === 404) {
      return { ok: false, kind: "not_found", message: "That piece is not in the catalogue." };
    }

    if (!response.ok) {
      const error = (body as { error?: { message?: string; requestId?: string } } | null)?.error;
      return {
        ok: false,
        kind: "error",
        message: error?.message ?? `The product responded with status ${response.status}.`,
        requestId: error?.requestId ?? null,
      };
    }

    const parsed = productDetailSchema.safeParse(body);
    if (!parsed.success) {
      return {
        ok: false,
        kind: "error",
        message: "The product returned an unexpected shape.",
        requestId: null,
      };
    }

    return { ok: true, product: parsed.data };
  } catch {
    return {
      ok: false,
      kind: "error",
      message:
        "The product is not reachable yet. The API may be waking up - this page retries on its own once it answers.",
      requestId: null,
    };
  }
});

/** Display order from the UI plan; only categories with pieces are rendered. */
export const CATEGORY_ORDER = ["desks", "chairs", "storage", "tables"] as const;
export const CATEGORY_LABELS: Record<string, string> = {
  desks: "Desks",
  chairs: "Chairs",
  storage: "Storage",
  tables: "Tables",
};

export function categoryLabel(key: string): string {
  const known = CATEGORY_LABELS[key];
  if (known) return known;
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export type CategoryTile = {
  key: string;
  label: string;
  count: number;
  imageUrl: string | null;
};

/** Real counts only: categories with no published piece never appear. */
export function categoryTiles(products: ProductSummary[]): CategoryTile[] {
  const keys = [
    ...CATEGORY_ORDER,
    ...new Set(products.map((product) => product.category)).values(),
  ];
  const unique = [...new Set(keys)];

  return unique
    .map((key) => {
      const items = products.filter((product) => product.category === key);
      return {
        key,
        label: categoryLabel(key),
        count: items.length,
        imageUrl: items[0]?.imageUrl ?? null,
      } satisfies CategoryTile;
    })
    .filter((tile) => tile.count > 0);
}
