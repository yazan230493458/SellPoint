import assert from "node:assert/strict";
import test from "node:test";
import {
  REFRESH_REUSE_GRACE_MS,
  shouldTreatRefreshAsReuseAttack,
} from "../lib/refresh-rotation.js";

test("shouldTreatRefreshAsReuseAttack ignores recently revoked tokens (rotation race)", () => {
  const recent = new Date(Date.now() - 1_000);
  assert.equal(shouldTreatRefreshAsReuseAttack(recent), false);
});

test("shouldTreatRefreshAsReuseAttack flags stale revoked tokens as reuse", () => {
  const stale = new Date(Date.now() - REFRESH_REUSE_GRACE_MS - 1);
  assert.equal(shouldTreatRefreshAsReuseAttack(stale), true);
});

test("shouldTreatRefreshAsReuseAttack treats grace boundary as non-reuse", () => {
  const atBoundary = new Date(Date.now() - REFRESH_REUSE_GRACE_MS + 500);
  assert.equal(shouldTreatRefreshAsReuseAttack(atBoundary), false);
});