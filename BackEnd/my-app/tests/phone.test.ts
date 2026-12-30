import assert from "node:assert/strict";
import test from "node:test";
import { assertValidE164, normalizePhoneToE164 } from "../lib/phone.js";

test("normalizePhoneToE164 accepts international input", () => {
  const value = normalizePhoneToE164("+966581664143");
  assert.equal(value, "+966581664143");
  assert.equal(assertValidE164(value!), true);
});