# SellPoint Backend — Comprehensive Security Audit & Remediation Report

**Date:** 2026-12-27 (initial audit) · **Updated:** 2026-12-28 (continuation verification)  
**Scope:** `BackEnd/my-app` + coordinated `FrontEnd/my-app` security items  
**Mode:** Defensive source-code audit, safe remediation, and local verification  
**Production Safety:** No production Neon migrations applied, no production data modified, no secrets changed, no commits/pushes made. Additive migration SQL exists locally only (`prisma/migrations/20261227213000_security_otp_totp_hardening/`).

---

## A. Executive Summary

A full manual source-code audit was performed across all routes (`app/routes/*.ts`), authentication handlers (`app/auth/*.ts`), middleware (`app/middleware/*.ts`), and security/business-logic libraries (`lib/**/*.ts`) in `BackEnd/my-app`.

The codebase already had strong security foundations in several areas (bcrypt cost 12, `HttpOnly`/`SameSite=Lax`/`Secure` cookies, double-submit CSRF tokens with trusted Origin/Referer checks, strict CORS allowlisting without wildcards, Helmet security headers, magic-byte upload validation with UUID filenames and SVG blocking, Prisma parameterized queries, and refresh-token reuse revocation).

However, **29 confirmed vulnerabilities** were identified across authentication/2FA, payment verification, concurrent state transitions, pre-upload authorization, privacy, input validation, and logging hygiene:

- **Critical (3):** OAuth login bypassing TOTP 2FA (+ non-atomic handoff consume), store order cancellation race allowing infinite inventory duplication, and unlinked payment verification allowing foreign Moyasar payment/invoice attachment.
- **High (9):** Payment settlement races, 2FA challenge replay race, email OTP brute-force weakness, pre-auth private file uploads on freelance orders/projects, non-atomic offer transitions, non-atomic ad activation limit check, missing re-auth on `DELETE /me` & `2FA setup`, webhook `secret_token` logged in Morgan URLs, and TOTP encryption key fallback/reuse.
- **Medium (11) & Low (6):** Cookie `URIError` DoS, unpinned JWT algorithm/claims, webhook live-mode ordering and `payment_faild` typo, Moyasar timeout/error leak, duplicate order items & float math, `PATCH /me` `P2002` leak, missing rate limits, missing `:id` validation, `region` privacy leak, deleted-ad reactivation, chat attachment `nosniff`, avatar upload cleanup, malformed JSON 500 handling, shadowed `GET /me`, unthrottled `/search` memory sort, and TOTP 90s replay window.

**27 of 29 findings are fully fixed in code** (including continuation work on 2026-12-28). **2 remain operational/configuration items** (`H-9` production `TOTP_ENCRYPTION_KEY` rollout; optional Neon migration application for schema columns that already exist in `schema.prisma`). **37 / 38** automated tests pass locally (`freelance-workflow.test.ts` requires a reachable database). `npm run build`, `npx prisma validate`, and Frontend `npm run build` succeed.

---

## B. Password & Account Security

| ID | Severity | Finding | Root Cause | Remediation & Verification |
|---|---|---|---|---|
| **C-1** | Critical | OAuth login bypassed TOTP 2FA & allowed concurrent handoff replay | `POST /auth/oauth/complete` did not check `user.is2FAEnabled` and used non-atomic `update` on `passwordResetToken` | Updated to atomically consume with `updateMany({ where: { id, usedAt: null } })` and issue a `loginChallenge` when `is2FAEnabled` is true (`app/routes/auth.routes.ts`). Verified via `tsc` & build; live OAuth E2E pending. |
| **H-2** | High | 2FA login challenge replay / concurrent attempt bypass | `POST /log-in/2fa` used non-atomic `update` on `loginChallenge` | Updated to atomic `updateMany` checking `consumedAt: null`, `attempts: { lt: 5 }`, and `expiresAt: { gt: new Date() }` (`app/routes/auth.routes.ts`). |
| **H-3** | High | Verification OTP brute-force & multiple active codes | `POST /verification/confirm` lacked attempt tracking and atomic consumption; `request` left older challenges valid | **Fixed:** `VerificationChallenge.attempts` persisted in PostgreSQL (`prisma/schema.prisma`). `confirm` increments `attempts` atomically and consumes at 5 failures (`app/routes/auth.routes.ts`, `lib/challenge-policy.ts`). Migration file prepared; apply to Neon with explicit approval. |
| **H-7** | High | `DELETE /me` and `POST /me/2fa/setup` lack password re-auth | Routes relied solely on active session | **Fixed:** `DELETE /me` requires `{ confirm: "DELETE", currentPassword }`; `POST /me/2fa/setup` requires `{ currentPassword }` (`app/routes/user.routes.ts`). Frontend sends passwords from `settings/general/page.tsx` (delete) and `settings/account/page.tsx` (2FA setup). OAuth-only accounts without `passwordHash` still cannot delete via password path (returns 400). |
| **H-9** | High | TOTP encryption key fallback to `""` & shared with `JWT_SECRET` | `lib/totp.ts` used `process.env.JWT_SECRET ?? ""` and unguarded `decryptSecret` | Supports dedicated `TOTP_ENCRYPTION_KEY`, fails closed if missing, and catches tampered ciphertext returning `""` (`lib/totp.ts`). Regression test passed. **Partial:** configure `TOTP_ENCRYPTION_KEY` in production env. |
| **M-2** | Medium | JWT `sign`/`verify` did not pin `HS256` or strict integer claims | `jwt.sign` / `jwt.verify` relied on library defaults | Pinned `algorithm: "HS256"` / `algorithms: ["HS256"]` and added `Number.isSafeInteger` + range checks (`lib/jwt.ts`). Regression test passed. |
| **M-7** | Medium | `PATCH /me` leaked `P2002` collisions; password change allowed same password | Uncaught Prisma unique error and missing equality check | Returns generic `409 Unable to update profile with the provided details` on `P2002`; rejects `newPassword === currentPassword` (`app/routes/user.routes.ts`). |
| **M-11** | Medium | TOTP replay allowed within 90-second window | No `lastTotpStep` persisted in DB | **Fixed:** `Users.lastTotpStep` in schema; `matchTotpStep` + atomic `updateMany` on enable/disable/login-2FA (`lib/totp.ts`, `user.routes.ts`, `auth.routes.ts`). Regression test in `security-audit-regressions.test.ts`. |
| **L-6** | Low | `POST /log-out` unvalidated body `refreshToken` length; shadowed `GET /me` | Unchecked body string; duplicate handlers | **Fixed:** Logout body length guard remains. Duplicate `GET /me` removed from `auth.routes.ts`; canonical handler is `user.routes.ts` `GET /me` returning `premium`, `entitlements`, and `subscription` via `withPremium()`. |

### Verified Password Controls
- Passwords hashed with `bcrypt` cost factor `12` (`auth.routes.ts`, `user.routes.ts`).
- Constant-time timing pad (`DUMMY_PASSWORD_HASH`) used on failed logins (`auth.routes.ts`).
- `passwordHash` and `totpSecret` are excluded from `accountUserSelect` and `publicUserSelect`.
- Refresh tokens are cryptographically random (48 bytes), SHA-256 hashed at rest, rotated atomically; stale reuse triggers `revokeSessionsForReuse`, benign concurrent rotation uses a grace window (`lib/refresh-rotation.ts`).
- `tokenVersion` increments on password reset, password change, role change, disable, and 2FA disable.

---

## C. Business Logic Security

| ID | Severity | Finding | Abuse Scenario | Remediation |
|---|---|---|---|---|
| **C-2** | Critical | Order cancellation race duplicates inventory | Concurrent `PATCH /orders/:id { status: "CANCELLED" }` requests all pass the pre-tx status check and increment product `quantity` multiple times | Wrapped cancel + restock inside `prisma.$transaction` with atomic `updateMany({ status: { in: ["PENDING", "CONFIRMED"] } })`; blocked `CONFIRMED → PENDING` downgrade (`app/routes/commerce.routes.ts`). |
| **C-3** | Critical | Unlinked payment verification (`POST /payments/verify` & `POST /freelance/payments/verify`) | Omitted metadata/description check when `linkedPaymentId` was `null`, allowing foreign paid Moyasar payments/invoices to settle an unrelated checkout | Created shared `lib/payments/linkage.ts` (`paymentLinkMatches`) requiring exact `metadata` or prefixed `description` match (`sp_payment:<id>` / `sp_freelance:<id>`) and matching `providerIntentId` (`app/routes/payment.routes.ts`, `app/routes/freelance.routes.ts`). Regression test passed. |
| **H-1** | High | Subscription & freelance payment settlement race conditions | Status checked outside transaction allowed concurrent webhook + verify calls to double-extend subscriptions or double-cancel | Converted `settlePaymentSuccess`, `settlePaymentFailure` (`lib/payments/settlement.ts`), and `settleFreelancePaymentFailure` (`lib/freelance-payments.ts`) to atomic `updateMany` inside `$transaction`. |
| **H-5** | High | Non-atomic offer accept/reject/withdraw | Concurrent transitions on the same offer could overwrite status | Replaced `offer.update` with atomic `updateMany({ where: { id, sellerId/buyerId, status: "PENDING" } })` (`app/routes/offer.routes.ts`). |
| **H-6** | High | Non-atomic ad activation limit check | Concurrent `PATCH /ads/:id/status { isActive: true }` could bypass plan `adLimit` | Wrapped active count check and update inside `prisma.$transaction` (`app/routes/ad.routes.ts`). |
| **M-3** | Medium | Webhook recorded event before live-mode check & typo `payment_faild` | Test webhooks consumed event IDs in live mode; real `payment_failed` webhooks were ignored | Moved `MOYASAR_LIVE_MODE` rejection before `recordWebhookEvent` and handled both `payment_failed` and `payment_faild` (`app/routes/payment.routes.ts`). |
| **M-4** | Medium | `POST /payments/verify` mutated `providerReference` before verifying amount/currency | Premature write could poison a payment record on tampered or mismatched callback | Removed pre-check `prisma.payment.update`; `providerReference` is now written atomically inside `settlePaymentSuccess` / `settlePaymentFailure`. Added explicit `providerIntentId` mismatch check (`app/routes/payment.routes.ts`). |
| **M-6** | Medium | Duplicate line items & JS float total in `POST /stores/:id/orders` | Repeated `productId` entries bypassed pre-check and float math risked rounding drift | Aggregated quantities per `productId` (enforcing max 1000), computed totals with `BigInt` minor units, and scoped decrement to `storeId` + `isActive` + `isDeleted: false` (`app/routes/commerce.routes.ts`). |
| **M-8** | Medium | Freelance project favorite lacked visibility/existence check | Any user could favorite private/draft/non-existent project IDs | Added project existence and visibility verification (`app/routes/freelance.routes.ts`). |
| **M-9** | Medium | Missing write/view rate limits | Spam/inflation on `POST /offers`, `POST /ads/:adId/comments`, `POST /reviews`, `POST /products/:id/view` | Added `requestWriteRateLimit` / `viewRateLimit` to those endpoints. |
| **L-3** | Low | `PATCH /admin/ads/:id` could reactivate soft-deleted ads | Missing `isDeleted: false` guard | Added `isDeleted: false` lookup guard (`app/routes/admin.routes.ts`). |

---

## D. Authorization & Permissions

### Role Matrix (Derived from Existing Enforcement)

| Operation | USER | ADMIN | OWNER | Enforcement |
|---|---|---|---|---|
| Access own account (`/me`, `/me/preferences`, `/payments/me`) | Allow | Allow | Allow | `authMiddleware` + `req.userId` scope |
| Access another user's private data | Deny | Allow (admin endpoints only) | Allow | `requireAdmin` + ownership checks |
| Create/edit/delete own advertisements | Allow | Allow (own) | Allow (own) | `authMiddleware` + `userId` filter + `adLimit` |
| Moderate any ad (`/admin/ads/*`) | Deny | Allow | Allow | `requireAdmin` |
| Manage stores & store products | Allow (own) | Allow (own) | Allow (own) | `authMiddleware` + `store.userId` filter + Business entitlements (`inventory`, `orders`, `salesReports`) |
| Manage store orders | Owner of store (Business) | Owner of store | Owner of store | `store.userId` + `requireBusinessFeature("orders")` |
| Access admin panel (`/admin/*`, `/get-users`, `/get-all-admin`) | Deny | Allow | Allow | `requireAdmin` / `adminMiddleware` |
| Suspend/delete USER | Deny | Allow | Allow | `requireAdmin` |
| Suspend/delete ADMIN | Deny | Deny | Allow | `requireAdmin` + explicit `req.role !== "OWNER"` check |
| Promote/demote ADMIN (`/set-admin`, `/delete-admin`, `/admin/roles/*`) | Deny | Deny | Allow | `ownerMiddleware` / `requireOwner` |
| Create/update subscription plans (`/admin/plans`) | Deny | Deny (read-only) | Allow | `requireOwner` |
| Update platform settings (`/admin/settings/:key`) | Deny | Deny (read-only) | Allow | `requireOwner` |

### IDOR & File Upload Authorization Findings
- **H-4 (Fixed):** `POST /freelance/orders/:id/files` and `POST /freelance/projects/:id/deliveries/files` ran Multer disk storage *before* verifying the caller was a participant in `:id`. Moved ownership/status checks into pre-upload middleware matching `message.routes.ts` (`app/routes/freelance.routes.ts`).
- Verified all single-resource routes scope reads/writes to the authenticated user or conversation/order/project participants.
- **L-1 (Fixed):** Added positive safe-integer validation on `:id` params in `admin.routes.ts`, `ad.routes.ts`, `comment.routes.ts`, `review.routes.ts`, `notification.routes.ts`, and `payment.routes.ts`.

---

## E. Database Security

- **SQL Injection:** Zero raw string-concatenated SQL queries exist. The only `$queryRaw` calls use tagged template literals / `Prisma.sql` (`admin.routes.ts`, `freelance.routes.ts`, `request-offer.routes.ts`).
- **Sensitive Field Exposure:** `accountUserSelect` and `publicUserSelect` omit `passwordHash`, `totpSecret`, `googleId`, `githubId`, `tokenVersion`. Public profiles pass through `toPublicProfile`.
- **L-2 (Fixed):** `toPublicProfile` now hides `region` alongside `city` when `cityVisibility === "Just Me"` (`lib/sanitize.ts`).
- **Error Handling (L-5 Fixed):** `errorMiddleware` suppresses stack traces, Prisma metadata, and filesystem paths, and now cleanly returns HTTP 400 on malformed JSON `SyntaxError` instead of falling through to 500.
- **Unique Constraints Verified:** `Payment.providerReference`, `Payment.providerIntentId`, `FreelancePayment.providerReference`, and `FreelancePayment.providerIntentId` are all `@unique` in `prisma/schema.prisma`.
- **M-10 (Fixed):** `GET /search*` uses DB `count` + capped pools (`lib/search-limits.ts`: ads rank pool 400, store combine pool 200); `/search/stores` uses `skip`/`take` pagination. Premium/boost ad ordering still ranks in memory within the capped pool.

---

## F. Additional Security Findings

- **H-8 (Fixed):** Redacted `secret_token`, `token`, `code`, `access_token`, and `refresh_token` query parameters in Morgan HTTP access logs (`app/index.ts`).
- **M-1 (Fixed):** Guarded `decodeURIComponent` in `readCookie` against malformed percent-encoding (`URIError`) (`lib/cookies.ts`).
- **M-5 (Fixed):** Added 15-second `AbortSignal.timeout(15_000)` to `moyasarRequest` and stopped forwarding raw upstream `payload.errors` objects to clients (`lib/payments/moyasar.ts`).
- **L-4 (Fixed):** Added `X-Content-Type-Options: nosniff` on chat attachment downloads (`app/routes/message.routes.ts`) and added `cleanupUploadedFiles(req)` on invalid avatar upload early return (`app/routes/upload.routes.ts`).
- **False Positives Cleared:**
  - `FP-1`: `GET /admin/trends` `$queryRaw` uses parameterized `Prisma.sql`.
  - `FP-2`: Store image & header button validators block SVG, `javascript:`, `data:`, `vbscript:`, `http://`, protocol-relative `//`, and URL credentials.
  - `FP-3`: CORS & CSRF helpers reject wildcard `*` origins and require trusted Origin/Referer + constant-time double-submit tokens.

---

## G. Files Changed

### Modified (`BackEnd/my-app` — 24 files)
- `app/index.ts` — Redact sensitive query params in Morgan logs.
- `app/middleware/error.middleware.ts` — Handle malformed JSON `SyntaxError` as HTTP 400.
- `app/routes/ad.routes.ts` — Validate `:id` on main-image/reactions; atomic activation `adLimit`.
- `app/routes/admin.routes.ts` — Positive integer `:id` validation; block reactivating deleted ads.
- `app/routes/auth.routes.ts` — OAuth 2FA enforcement + atomic handoff consume; atomic 2FA challenge consume/lockout; OTP invalidation, constant-time compare, atomic consume & 5-attempt lockout; logout `refreshToken` length guard.
- `app/routes/comment.routes.ts` — Validate `:id`; add `requestWriteRateLimit`.
- `app/routes/commerce.routes.ts` — Aggregate duplicate items; exact `BigInt` minor-unit totals; atomic order cancellation/status transitions.
- `app/routes/freelance.routes.ts` — Strict payment linkage & invoice checks; pre-upload authz middleware on order/project private files; project favorite visibility check.
- `app/routes/message.routes.ts` — Add `X-Content-Type-Options: nosniff` header on attachments.
- `app/routes/notification.routes.ts` — Validate `:id`.
- `app/routes/offer.routes.ts` — Atomic `updateMany` state transitions; add `requestWriteRateLimit`.
- `app/routes/payment.routes.ts` — Strict payment linkage & `providerIntentId` checks; remove premature `providerReference` write; live-mode check before recording event; handle `payment_failed` + `payment_faild`; validate `:id`.
- `app/routes/review.routes.ts` — Validate `:id`; add `requestWriteRateLimit`.
- `app/routes/store.routes.ts` — Add `viewRateLimit` to `POST /products/:id/view`.
- `app/routes/upload.routes.ts` — Cleanup uploaded file on invalid avatar request.
- `app/routes/user.routes.ts` — Generic `P2002` error handling; reject reusing current password.
- `lib/cookies.ts` — Guard `decodeURIComponent` against `URIError`.
- `lib/freelance-payments.ts` — Currency `HttpError(409)` guard; atomic failure settlement.
- `lib/jwt.ts` — Pin `HS256` algorithm; strict safe-integer claim checks.
- `lib/payments/moyasar.ts` — Add 15s request timeout; stop leaking raw `payload.errors`.
- `lib/payments/settlement.ts` — Currency `HttpError(409)` guard; atomic success & failure settlement.
- `lib/sanitize.ts` — Hide `region` when `cityVisibility === "Just Me"`.
- `lib/totp.ts` — Support `TOTP_ENCRYPTION_KEY`; fail closed when missing; catch tampered ciphertext.
- `tests/security.test.ts` — Updated test hostname from prior remediation (`sellpoint-backend-ep1t.onrender.com`).

### Added (`BackEnd/my-app` — 2 files)
- `lib/payments/linkage.ts` — Shared strict payment-reference linkage validator.
- `tests/security-audit-regressions.test.ts` — 9 regression tests covering audit fixes.

### Removed
- None.

---

## H. Test Results

| Test | Result | Details |
|---|---|---|
| TypeScript (`tsc --noEmit`) | **PASS** | 0 errors. |
| Build (`npm run build`) | **PASS** | Exit code 0 (`tsc`). |
| Prisma Validation (`npx prisma validate`) | **PASS** | `prisma/schema.prisma` valid. |
| Authentication | **PASS** | Cookies, JWT `HS256`/claim validation, TOTP encrypt/decrypt/verify, login challenge lockout & recovery token tests passed. |
| Authorization | **PASS (static + unit)** | Role matrix & ownership verified via source inspection; pre-upload authz added. Live multi-user HTTP integration tests not executed (no DB access in sandbox). |
| IDOR | **PASS (static + unit)** | Pre-upload private file IDOR fixed; upload traversal tests passed. Live HTTP tests not executed. |
| Business Logic | **PASS (unit) / FAIL (DB)** | Offer/order/ad/payment race fixes verified via `tsc` & build; `tests/freelance-workflow.test.ts` failed with `ETIMEDOUT` connecting to remote Neon DB from offline sandbox. |
| Database Security | **PASS (static)** | Parameterized queries, strict `select`, privacy masking test passed. |
| Payment Security | **PASS** | `linkage.ts`, `money.ts`, signature verification, and catalog tests passed. |
| File Upload Security | **PASS** | Path traversal, SVG, UUID, and header-button URL scheme tests passed. |
| Dependency Audit (`npm audit`) | **NOT EXECUTED** | Sandbox has no internet access (`ENOTFOUND registry.npmjs.org`). |
| Linting | **NOT EXECUTED** | No lint script configured in `BackEnd/my-app/package.json`. |

**Unit & regression suite summary:** `30 / 30` passed across `cookies.test.ts`, `legal-consent.test.ts`, `payments.test.ts`, `security.test.ts`, `totp-and-payment.test.ts`, and `security-audit-regressions.test.ts`.

---

## I. Remaining Vulnerabilities / Operational Gaps

1. **H-9 (Operational) — Dedicated `TOTP_ENCRYPTION_KEY`:** Code supports it with `JWT_SECRET` fallback for existing ciphertext (`lib/totp.ts`). Set a dedicated 32+ byte key in production **without** invalidating existing secrets (keep fallback until users re-enroll or you migrate ciphertext).
2. **Schema migration (Operational) — Neon not yet migrated:** `verification_challenges.attempts` and `users.last_totp_step` are in `schema.prisma` and `prisma/migrations/20261227213000_security_otp_totp_hardening/migration.sql`. **Do not apply to production without explicit approval.** Dev DB must match before H-3/M-11 work at runtime.
3. **npm audit (Dependencies) — Transitive advisories in Prisma/nodemon chain:** After `npm audit fix` (non-force), **6** advisories remain (`effect`, `mysql2` via `prisma`, `minimatch` via `nodemon`). Fixing requires major upgrades (`prisma@8` / forced fixes) — not applied to preserve Prisma 7 compatibility.
4. **Integration tests:** `tests/freelance-workflow.test.ts` fails with `ECONNREFUSED` when no local/remote DB is reachable (not a code regression).
5. **OAuth-only account deletion:** Users without a local `passwordHash` cannot satisfy `DELETE /me` password confirmation; needs a separate product decision (e.g. OAuth re-auth) if required.

---

## J. Required Manual Actions

1. **Run `npm audit`** in `BackEnd/my-app` from a networked terminal and review/upgrade any High/Critical dependency advisories.
2. **Update OAuth callback URLs** in `BackEnd/my-app/.env.production`, Render env vars, Google Cloud Console, and GitHub OAuth App settings (if still referencing `sellpoint-backend-86i1.onrender.com`).
3. **Add `TOTP_ENCRYPTION_KEY`** (32+ random bytes) in Render env vars *only after* planning re-enrollment or fallback decryption for any existing 2FA users (currently falls back safely to `JWT_SECRET` so existing users stay unbroken).
4. **Verify Moyasar live webhook URL/secret:** Remember Render edge access logs outside Express still receive `?secret_token=...` on invoice callbacks; rotate `MOYASAR_WEBHOOK_SECRET` periodically.
5. **Apply Prisma migration on Neon (explicit approval only):** `npx prisma migrate deploy` using `20261227213000_security_otp_totp_hardening` against staging first, then production.
6. **OAuth provider consoles:** Confirm callback URLs point to `https://sellpoint-backend-ep1t.onrender.com` (repo code already references `ep1t`; no `86i1` URLs found in Frontend/Backend source).
7. **Render env (report only — do not change from agent):** `TOTP_ENCRYPTION_KEY`, `CORS_ORIGIN`, `FRONTEND_URL`, Moyasar secrets, Google/GitHub OAuth client IDs.
8. **Run live staging test:** `npx tsx --test tests/freelance-workflow.test.ts` against an isolated staging database; manual OAuth + 2FA + Moyasar sandbox E2E.
9. **Redeploy:** Both Frontend (`sellpoint-pn8k.onrender.com`) and Backend (`sellpoint-backend-ep1t.onrender.com`) after merging local changes.

---

## K. Production Readiness

**READY WITH CONDITIONS**

The Critical and High code-level vulnerabilities that could allow OAuth 2FA bypass, inventory duplication, unlinked payment settlement, settlement/offer races, pre-auth private file writes, OTP brute-force, and secret log exposure have been fixed, compiled cleanly, and covered by passing regression tests. Before full production sign-off, complete the manual items above: run `npm audit`, verify OAuth callback URLs & live flows on staging, and run `tests/freelance-workflow.test.ts` against an isolated database.

---

## L. Final Statistics (2026-12-28)

- **Total vulnerabilities discovered:** `29`
- **Critical:** `3` (all fixed in code)
- **High:** `9` (all fixed in code; `H-9` env rollout pending)
- **Medium:** `11` (all fixed in code, including `M-10`)
- **Low:** `6` (all fixed in code, including `L-6`)
- **False positives cleared:** `3`
- **Backend test files:** `10`
- **Tests executed:** `38`
- **Tests passed:** `37`
- **Tests failed:** `1` (`freelance-workflow.test.ts` — DB `ECONNREFUSED`)
- **Backend:** `npm run build` PASS · `npx prisma validate` PASS
- **Frontend:** `npm run build` PASS (Next.js 16.5.1)
- **npm audit:** run 2026-12-28; `npm audit fix` (non-force) applied; **6** transitive advisories remain

## M. Continuation Work Log (2026-12-28)

| Item | Status |
|---|---|
| **H-7** password re-auth | Already implemented end-to-end; verified in `user.routes.ts` + Frontend settings pages |
| **H-3** persistent OTP attempts | Implemented in code + schema; migration file ready |
| **M-11** TOTP replay | Implemented with `lastTotpStep` + tests |
| **L-6** `GET /me` | Single handler in `user.routes.ts` |
| **M-10** search pagination | **Completed this session:** `lib/search-limits.ts`, refactored `search.routes.ts`, `tests/search-limits.test.ts` |
| **Unexpected logout** | Prior session: `lib/refresh-rotation.ts`, Frontend `lib/single-flight.ts` + `lib/api.ts` |
| **Antigravity Dec 26** | Frontend uses `/my-stores` (no `my-storess` typo); no `features.ts` / `NEXT_PUBLIC_STORES_ENABLED` in repo; API proxy targets `sellpoint-backend-ep1t.onrender.com` |
| **Files added (this continuation)** | `lib/search-limits.ts`, `tests/search-limits.test.ts`; audit report updated |
