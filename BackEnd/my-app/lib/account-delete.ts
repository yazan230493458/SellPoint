import bcrypt from "bcrypt";
import { HttpError } from "./http.js";

export type DeleteAccountUser = {
  role: string;
  passwordHash: string | null;
  email: string;
  googleId: string | null;
  githubId: string | null;
};

export type DeleteAccountBody = {
  confirm: "DELETE";
  currentPassword?: string;
  confirmEmail?: string;
};

export type AccountDeletionVerification = "password" | "email" | "unavailable";

export const getAccountDeletionVerification = (
  user: Pick<DeleteAccountUser, "passwordHash" | "googleId" | "githubId">,
): AccountDeletionVerification => {
  if (user.passwordHash) return "password";
  if (user.googleId || user.githubId) return "email";
  return "unavailable";
};

export const verifyAccountDeletion = async (
  user: DeleteAccountUser | null,
  body: DeleteAccountBody,
) => {
  if (!user) {
    throw new HttpError(401, "Unauthorized");
  }

  if (user.passwordHash) {
    if (!body.currentPassword || !(await bcrypt.compare(body.currentPassword, user.passwordHash))) {
      throw new HttpError(400, "Current password is incorrect");
    }
    return;
  }

  const hasOAuth = Boolean(user.googleId || user.githubId);
  if (!hasOAuth) {
    throw new HttpError(400, "Account verification is required before deletion");
  }

  const confirmedEmail = body.confirmEmail?.trim().toLowerCase() ?? "";
  if (!confirmedEmail || confirmedEmail !== user.email.trim().toLowerCase()) {
    throw new HttpError(400, "Confirm your account email to delete this OAuth-linked account");
  }
};