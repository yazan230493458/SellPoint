import prisma from "./prisma.js";
import { HttpError } from "./http.js";
import { issueSession, revokeSessionsForReuse } from "./session.js";

/**
 * After rotation, the previous refresh token is revoked immediately. A second
 * in-flight request (another tab or parallel 401 retries) may still present that
 * token within a short window — that is not theft; only longer-delay reuse is.
 */
export const REFRESH_REUSE_GRACE_MS = 30_000;

export const shouldTreatRefreshAsReuseAttack = (revokedAt: Date) =>
  Date.now() - revokedAt.getTime() > REFRESH_REUSE_GRACE_MS;

export type RefreshRotationUser = {
  id: number;
  username: string | null;
  role: string;
  tokenVersion: number;
  isActive: boolean;
  deletedAt: Date | null;
};

type StoredRefreshRow = {
  id: number;
  expiresAt: Date;
  revokedAt: Date | null;
  user: RefreshRotationUser;
};

const assertRefreshRowUsable = (stored: StoredRefreshRow | null) => {
  if (!stored || stored.expiresAt <= new Date() || !stored.user.isActive || stored.user.deletedAt) {
    throw new HttpError(401, "Invalid token");
  }
};

export const rotateRefreshTokenSession = async (
  stored: StoredRefreshRow | null,
  identity: (user: RefreshRotationUser) => {
    id: number;
    username: string | null;
    role: string;
    tokenVersion: number;
  },
) => {
  assertRefreshRowUsable(stored);
  const row = stored as StoredRefreshRow;

  if (row.revokedAt) {
    if (shouldTreatRefreshAsReuseAttack(row.revokedAt)) {
      await revokeSessionsForReuse(row.user.id);
    }
    throw new HttpError(401, "Invalid token");
  }

  const rotated = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (rotated.count !== 1) {
    throw new HttpError(401, "Invalid token");
  }

  const profile = identity(row.user);
  return issueSession({
    id: profile.id,
    username: profile.username ?? `user-${profile.id}`,
    role: profile.role,
    tokenVersion: profile.tokenVersion,
  });
};