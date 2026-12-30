import assert from "node:assert/strict";
import test from "node:test";
import { normalizePhoneToE164, isValidE164Phone } from "../lib/phone";

test("normalizePhoneToE164 formats Saudi national numbers", () => {
  const value = normalizePhoneToE164("581664143", "SA");
  assert.ok(value);
  assert.equal(isValidE164Phone(value!), true);
  assert.ok(value!.startsWith("+966"));
});

test("normalizePhoneToE164 preserves valid US numbers", () => {
  const value = normalizePhoneToE164("+12025550123", "US");
  assert.equal(value, "+12025550123");
});