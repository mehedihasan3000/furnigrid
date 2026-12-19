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

/** Three rows of three at the desktop grid width. */
export const COLLECTION_PAGE_SIZE = 9;

export type CollectionQuery = {
  category?: string;
  q?: string;
  sort: CollectionSort;
  page: number;
};

type RawParams = {
  category?: string | string[];
  q?: string | string[];
  sort?: string | string[];
  page?: string | string[];
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parseCollectionQuery(raw: RawParams): CollectionQuery {
  const sortParam = first(raw.sort);
  const sort = COLLECTION_SORTS.some((option) => option.key === sortParam)
    ? (sortParam as CollectionSort)
    : "featured";
  const pageParam = Number.parseInt(first(raw.page) ?? "", 10);

  return {
    category: first(raw.category)?.trim().toLowerCase() || undefined,
    q: first(raw.q)?.trim() || undefined,
    sort,
    page: Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1,
  };
}

/** Build a collections URL, merging a patch into the current query. */
export function collectionHref(
  query: CollectionQuery,
  patch: Partial<CollectionQuery> = {},
): string {
  const next = { ...query, ...patch };
  // Changing what is shown always returns to the first page. Explicit page
  // patches (the pagination links) are left alone.
  if (("category" in patch || "q" in patch || "sort" in patch) && !("page" in patch)) {
    next.page = 1;
  }

  const params = new URLSearchParams();
  if (next.category) params.set("category", next.category);
  if (next.q) params.set("q", next.q);
  if (next.sort && next.sort !== "featured") params.set("sort", next.sort);
  if (next.page > 1) params.set("page", String(next.page));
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

export type CollectionPage = {
  items: ProductSummary[];
  /** The requested page clamped into the available range. */
  page: number;
  totalPages: number;
  total: number;
  from: number;
  to: number;
};

/** Slice the filtered list into fixed pages, clamping out-of-range requests. */
export function paginateCollection(
  products: ProductSummary[],
  requestedPage: number,
): CollectionPage {
  const total = products.length;
  const totalPages = Math.max(1, Math.ceil(total / COLLECTION_PAGE_SIZE));
  const page = Math.min(Math.max(requestedPage, 1), totalPages);
  const start = (page - 1) * COLLECTION_PAGE_SIZE;
  const items = products.slice(start, start + COLLECTION_PAGE_SIZE);

  return {
    items,
    page,
    totalPages,
    total,
    from: total === 0 ? 0 : start + 1,
    to: start + items.length,
  };
}
