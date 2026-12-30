import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import { readCookie } from "../lib/cookies.js";
import { paymentLinkMatches, parseLinkedPaymentId } from "../lib/payments/linkage.js";
import { toPublicProfile } from "../lib/sanitize.js";
import { isOpenChallenge, nextFailedAttempt } from "../lib/challenge-policy.js";
import {
  isOwnedAdImage,
  isOwnedRequestImage,
  isSafeUploadSegment,
  messageAttachmentPath,
  resolveInsidePrivate,
  resolveInsideUploads,
} from "../lib/uploads.js";
import { validateStoreSections } from "../lib/store-header-buttons.js";
import { decryptSecret, encryptSecret, generateTotpSecret } from "../lib/totp.js";
import { errorMiddleware } from "../app/middleware/error.middleware.js";

test("readCookie handles malformed percent-encoding without throwing", () => {
  assert.equal(readCookie("sp_access=%E0%A4%A; other=ok", "sp_access"), "");
  assert.equal(readCookie("sp_access=%E0%A4%A; other=ok", "other"), "ok");
  assert.equal(readCookie("sp_access=valid%20value", "sp_access"), "valid value");
});

test("jwt verification enforces HS256 and rejects non-positive/non-integer claims", async () => {
  process.env.JWT_SECRET = "test-secret-key-for-sellpoint-audit-1234567890";
  const { signAccessToken, verifyAccessToken } = await import("../lib/jwt.js");

  const valid = signAccessToken({ userId: 42, username: "alice", role: "USER", tokenVersion: 0 });
  const decoded = verifyAccessToken(valid.token);
  assert.equal(decoded.userId, 42);
  assert.equal(decoded.username, "alice");

  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ userId: 1, username: "admin", role: "OWNER", tokenVersion: 0, jti: "x" }),
  ).toString("base64url");
  assert.throws(() => verifyAccessToken(`${header}.${payload}.`));

  const badId = jwt.sign(
    { userId: -5, username: "alice", role: "USER", tokenVersion: 0, jti: "jti-1" },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "15m" },
  );
  assert.throws(() => verifyAccessToken(badId));

  const badVersion = jwt.sign(
    { userId: 42, username: "alice", role: "USER", tokenVersion: 1.5, jti: "jti-2" },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "15m" },
  );
  assert.throws(() => verifyAccessToken(badVersion));
});

test("TOTP encryption fails closed when key is missing or ciphertext is tampered", () => {
  const prevJwt = process.env.JWT_SECRET;
  const prevTotp = process.env.TOTP_ENCRYPTION_KEY;
  try {
    process.env.TOTP_ENCRYPTION_KEY = "dedicated-totp-test-key-0123456789abcdef";
    const secret = generateTotpSecret();
    const cipher = encryptSecret(secret);
    assert.equal(decryptSecret(cipher), secret);

    const parts = cipher.split(".");
    const tampered = `${parts[0]}.${parts[1]}.AAAA`;
    assert.equal(decryptSecret(tampered), "");
    assert.equal(decryptSecret("malformed"), "");

    delete process.env.TOTP_ENCRYPTION_KEY;
    delete process.env.JWT_SECRET;
    assert.throws(() => encryptSecret(secret));
  } finally {
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
    if (prevTotp === undefined) delete process.env.TOTP_ENCRYPTION_KEY;
    else process.env.TOTP_ENCRYPTION_KEY = prevTotp;
  }
});

test("toPublicProfile hides region, city, email, and mobile when privacy is Just Me", () => {
  const user = {
    id: 7,
    username: "seller",
    email: "seller@example.com",
    firstName: "Sara",
    lastName: "Ali",
    mobileNumber: "+966500000000",
    region: "Riyadh Province",
    city: "Riyadh",
    bio: "Seller bio",
    avatarUrl: null,
    role: "USER" as const,
    evaluation: 4.5,
    isActive: true,
    is2FAEnabled: true,
    verifiedEmail: true,
    verifiedMobilePhone: true,
    acceptTerms: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  };
  const prefs = {
    mobileVisibility: "Just Me",
    emailVisibility: "Just Me",
    cityVisibility: "Just Me",
  };

  const otherView = toPublicProfile(user, prefs, 99);
  assert.equal(otherView.region, null);
  assert.equal(otherView.city, null);
  assert.equal(otherView.email, null);
  assert.equal(otherView.mobileNumber, null);
  assert.equal(otherView.role, undefined);

  const selfView = toPublicProfile(user, prefs, 7);
  assert.equal(selfView.region, "Riyadh Province");
  assert.equal(selfView.city, "Riyadh");
  assert.equal(selfView.email, "seller@example.com");
  assert.equal(selfView.mobileNumber, "+966500000000");
  assert.equal(selfView.role, "USER");
});

test("paymentLinkMatches rejects unlinked, mismatched, and cross-purpose references", () => {
  assert.equal(parseLinkedPaymentId("sp_payment:42", "sp_payment"), 42);
  assert.equal(parseLinkedPaymentId("sp_freelance:42", "sp_payment"), null);
  assert.equal(parseLinkedPaymentId("0", "sp_payment"), null);
  assert.equal(parseLinkedPaymentId("-1", "sp_payment"), null);

  assert.equal(
    paymentLinkMatches({
      expectedPaymentId: 42,
      metadataValue: "42",
      description: null,
      prefix: "sp_payment",
    }),
    true,
  );
  assert.equal(
    paymentLinkMatches({
      expectedPaymentId: 42,
      metadataValue: null,
      description: "sp_payment:42 Premium",
      prefix: "sp_payment",
    }),
    true,
  );
  assert.equal(
    paymentLinkMatches({
      expectedPaymentId: 42,
      metadataValue: null,
      description: "Unlinked external payment",
      prefix: "sp_payment",
    }),
    false,
  );
  assert.equal(
    paymentLinkMatches({
      expectedPaymentId: 42,
      metadataValue: "99",
      description: "sp_payment:42",
      prefix: "sp_payment",
    }),
    false,
  );
  assert.equal(
    paymentLinkMatches({
      expectedPaymentId: 42,
      metadataValue: null,
      description: "sp_payment:42 Premium",
      prefix: "sp_freelance",
    }),
    false,
  );
});

test("verification challenge policy enforces 5-attempt lockout", () => {
  const future = new Date(Date.now() + 60_000);
  assert.equal(isOpenChallenge({ consumedAt: null, expiresAt: future, attempts: 4 }), true);
  assert.equal(isOpenChallenge({ consumedAt: null, expiresAt: future, attempts: 5 }), false);
  assert.deepEqual(nextFailedAttempt(4), { attempts: 5, consumed: true });
});

test("TOTP matchTotpStep rejects replay of the same accepted time step", async () => {
  const { generateTotpSecret, matchTotpStep, totpAt } = await import("../lib/totp.js");
  const secret = generateTotpSecret();
  const counter = Math.floor(Date.now() / 30000);
  const code = totpAt(secret, counter);
  const first = matchTotpStep(secret, code, Date.now(), null);
  assert.equal(typeof first, "number");
  const replay = matchTotpStep(secret, code, Date.now(), first);
  assert.equal(replay, null);
});

test("upload path guards block traversal and invalid filenames", () => {
  assert.equal(isSafeUploadSegment("../etc"), false);
  assert.equal(isSafeUploadSegment("alice\\bob"), false);
  assert.equal(isSafeUploadSegment("alice"), true);
  assert.equal(resolveInsideUploads("users", "..", "..", "secret"), null);
  assert.equal(resolveInsidePrivate("freelance", "orders", "..", "..", "..", "secret"), null);
  assert.equal(
    messageAttachmentPath(10, "00000000-0000-0000-0000-000000000000.svg"),
    null,
  );
  assert.equal(
    isOwnedAdImage("/uploads/users/alice/1/adImages/../../bob/2/adImages/a.jpg", "alice", 1),
    false,
  );
  assert.equal(
    isOwnedRequestImage("/uploads/users/alice/requests/1/not-a-uuid.jpg", "alice", 1),
    false,
  );
});

test("store header buttons reject unsafe URL schemes", () => {
  const bad = (href: string) =>
    validateStoreSections([
      {
        type: "header",
        headerButtons: [
          { id: "btn1", label: "Home", icon: "House", href, enabled: true },
        ],
      },
    ]);

  assert.equal(bad("javascript:alert(1)"), "Invalid header button configuration");
  assert.equal(bad("data:text/html,hi"), "Invalid header button configuration");
  assert.equal(bad("http://example.com"), "Invalid header button configuration");
  assert.equal(bad("//evil.example/path"), "Invalid header button configuration");
  assert.equal(bad("https://user:pass@example.com"), "Invalid header button configuration");
  assert.equal(bad("https://sellpoint.example/store"), null);
  assert.equal(bad("/search?type=stores"), null);
});

test("errorMiddleware returns 400 for malformed JSON SyntaxError without leaking stack", () => {
  const err = Object.assign(new SyntaxError("Unexpected token } in JSON at position 5"), {
    status: 400,
  });
  let statusCode = 0;
  let body: unknown = null;
  const req = { locale: "en", header: () => undefined } as never;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as never;
  errorMiddleware(err, req, res, () => undefined);
  assert.equal(statusCode, 400);
  assert.deepEqual(body, { message: "Invalid input" });
});
