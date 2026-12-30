-- Security hardening migration (H-3 & M-11)
-- NOTE: Created as a migration file only. Do NOT run automatically against production.

-- H-3: Persistent attempt tracking for email/mobile verification OTP challenges
ALTER TABLE "verification_challenges"
  ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;

-- M-11: Persist last accepted TOTP time step to prevent code replay within the 90-second window
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "last_totp_step" INTEGER;
