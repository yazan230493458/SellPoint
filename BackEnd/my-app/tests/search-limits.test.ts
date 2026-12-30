import assert from "node:assert/strict";
import test from "node:test";
import {
  SEARCH_MAX_AD_RANK_POOL,
  SEARCH_MAX_PAGE_SIZE,
  clampSearchLimit,
  paginateSlice,
} from "../lib/search-limits.js";

test("clampSearchLimit enforces the search page size ceiling", () => {
  assert.equal(clampSearchLimit(1), 1);
  assert.equal(clampSearchLimit(SEARCH_MAX_PAGE_SIZE), SEARCH_MAX_PAGE_SIZE);
  assert.equal(clampSearchLimit(999), SEARCH_MAX_PAGE_SIZE);
  assert.equal(clampSearchLimit(0), 1);
});

test("paginateSlice returns the expected window", () => {
  const items = Array.from({ length: 10 }, (_, index) => index + 1);
  assert.deepEqual(paginateSlice(items, 1, 4), [1, 2, 3, 4]);
  assert.deepEqual(paginateSlice(items, 2, 4), [5, 6, 7, 8]);
  assert.deepEqual(paginateSlice(items, 3, 4), [9, 10]);
});

test("ad rank pool cap is a positive bounded integer", () => {
  assert.ok(Number.isInteger(SEARCH_MAX_AD_RANK_POOL));
  assert.ok(SEARCH_MAX_AD_RANK_POOL > 0);
  assert.ok(SEARCH_MAX_AD_RANK_POOL <= 2000);
});