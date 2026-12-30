import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../lib/api";

test("ApiError preserves status and message", () => {
  const error = new ApiError(403, "Forbidden");
  assert.equal(error.name, "ApiError");
  assert.equal(error.status, 403);
  assert.equal(error.message, "Forbidden");
  assert.ok(error instanceof Error);
});