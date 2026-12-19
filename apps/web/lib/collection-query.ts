import type { ProductSummary } from "@furnigrid/contracts";

/**
 * URL-driven state for the collections page: category, free-text search, and
 * sort order. Keeping it in the query string means every view is shareable and
 * works without JavaScript, and the page stays a server component.
 */

export const COLLECTION_SORTS = [
  { key: "featured", label: "Featured", short: "Featured" },
  { key: "price-asc", label: "Price: low to high", short: "Price ↑" },
  { key: "price-desc", label: "Price: high to low", short: "Price ↓" },
  { key: "name-asc", label: "Name: A-Z", short: "A-Z" },
] as const;

export type CollectionSort = (typeof COLLECTION_SORTS)[number]["key"];

export type CollectionQuery = {
  category?: string;
  q?: string;
  sort: CollectionSort;
};

type RawParams = {
  category?: string | string[];
  q?: string | string[];
  sort?: string | string[];
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parseCollectionQuery(raw: RawParams): CollectionQuery {
  const sortParam = first(raw.sort);
  const sort = COLLECTION_SORTS.some((option) => option.key === sortParam)
    ? (sortParam as CollectionSort)
    : "featured";

  return {
    category: first(raw.category)?.trim().toLowerCase() || undefined,
    q: first(raw.q)?.trim() || undefined,
    sort,
  };
}

/** Build a collections URL, merging a patch into the current query. */
export function collectionHref(
  query: CollectionQuery,
  patch: Partial<CollectionQuery> = {},
): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.category) params.set("category", next.category);
  if (next.q) params.set("q", next.q);
  if (next.sort && next.sort !== "featured") params.set("sort", next.sort);
  const search = params.toString();
  return search ? `/collections?${search}` : "/collections";
}

export function hasActiveFilters(query: CollectionQuery): boolean {
  return Boolean(query.category || query.q || query.sort !== "featured");
}

/** Filter by category and search terms, then apply the requested order. */
export function applyCollectionQuery(
  products: ProductSummary[],
  query: CollectionQuery,
): ProductSummary[] {
  let result = products;

  if (query.category) {
    result = result.filter((product) => product.category === query.category);
  }

  if (query.q) {
    const terms = query.q.toLowerCase().split(/\s+/).filter(Boolean);
    result = result.filter((product) => {
      const haystack = `${product.name} ${product.category} ${product.slug}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }

  switch (query.sort) {
    case "price-asc":
      return [...result].sort((a, b) => a.basePrice.amountMinor - b.basePrice.amountMinor);
    case "price-desc":
      return [...result].sort((a, b) => b.basePrice.amountMinor - a.basePrice.amountMinor);
    case "name-asc":
      return [...result].sort((a, b) => a.name.localeCompare(b.name));
    default:
      return result;
  }
}
