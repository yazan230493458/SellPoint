/** Hard cap on page size for all search endpoints. */
export const SEARCH_MAX_PAGE_SIZE = 50;

/**
 * Max rows loaded for premium/boost ranking on ads. Full match count still comes from DB `count`.
 * Pages deep in the ranked list may be empty when matches exceed this pool.
 */
/** Candidates loaded for premium/boost ranking before in-memory ordering. */
export const SEARCH_MAX_AD_RANK_POOL = 1_200;

/** Max store rows considered when merging into combined `/search` results. */
export const SEARCH_MAX_STORE_COMBINE_POOL = 200;

export const clampSearchLimit = (limit: number) =>
  Math.min(Math.max(1, Math.trunc(limit)), SEARCH_MAX_PAGE_SIZE);

export const paginateSlice = <T>(items: T[], page: number, limit: number) => {
  const safeLimit = clampSearchLimit(limit);
  const safePage = Math.max(1, Math.trunc(page));
  const start = (safePage - 1) * safeLimit;
  return items.slice(start, start + safeLimit);
};