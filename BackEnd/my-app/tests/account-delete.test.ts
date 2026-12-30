import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcrypt";
import { getAccountDeletionVerification, verifyAccountDeletion } from "../lib/account-delete.js";
import { HttpError } from "../lib/http.js";

test("getAccountDeletionVerification reflects password and OAuth linkage", () => {
  assert.equal(
    getAccountDeletionVerification({
      passwordHash: "hash",
      googleId: null,
      githubId: null,
    }),
    "password",
  );
  assert.equal(
    getAccountDeletionVerification({
      passwordHash: null,
      googleId: "g",
      githubId: null,
    }),
    "email",
  );
  assert.equal(
    getAccountDeletionVerification({
      passwordHash: null,
      googleId: null,
      githubId: null,
    }),
    "unavailable",
  );
});

test("verifyAccountDeletion accepts valid password accounts", async () => {
  const hash = await bcrypt.hash("CorrectPass1!", 12);
  await verifyAccountDeletion(
    {
      role: "USER",
      passwordHash: hash,
      email: "user@example.com",
      googleId: null,
      githubId: null,
    },
    { confirm: "DELETE", currentPassword: "CorrectPass1!" },
  );
});

test("verifyAccountDeletion accepts OAuth accounts with matching email", async () => {
  await verifyAccountDeletion(
    {
      role: "USER",
      passwordHash: null,
      email: "oauth@example.com",
      googleId: "google-123",
      githubId: null,
    },
    { confirm: "DELETE", confirmEmail: "oauth@example.com" },
  );
});

test("verifyAccountDeletion rejects OAuth accounts without email confirmation", async () => {
  await assert.rejects(
    () =>
      verifyAccountDeletion(
        {
          role: "USER",
          passwordHash: null,
          email: "oauth@example.com",
          googleId: "google-123",
          githubId: null,
        },
        { confirm: "DELETE" },
      ),
    (error: unknown) => error instanceof HttpError && error.status === 400,
  );
});