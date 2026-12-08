/**
 * In-memory security primitives for:
 *  1. JWT revocation blacklist (access & refresh JTIs until natural expiry)
 *  2. Per-account failed-login lockout tracker (5 failed attempts -> 15 min lock)
 *
 * Note: For multi-node horizontal scaling behind a load balancer, swap the
 * underlying Maps for Redis keys with TTLs.
 */

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

interface LoginAttemptRecord {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number | null;
}

// jti -> expiration timestamp (ms)
const revokedTokenMap = new Map<string, number>();

// normalized email -> failure record
const loginAttemptMap = new Map<string, LoginAttemptRecord>();

// Periodic cleanup every 10 minutes to prevent unbounded memory growth
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [jti, expMs] of revokedTokenMap.entries()) {
    if (expMs <= now) revokedTokenMap.delete(jti);
  }
  for (const [email, rec] of loginAttemptMap.entries()) {
    const expiredLock = rec.lockedUntil !== null && rec.lockedUntil <= now;
    const staleWindow = rec.lockedUntil === null && now - rec.firstFailureAt > ATTEMPT_WINDOW_MS;
    if (expiredLock || staleWindow) {
      loginAttemptMap.delete(email);
    }
  }
}, 10 * 60 * 1000);
cleanupInterval.unref();

export const revokeTokenId = (jti: string | undefined, expiresAtSeconds?: number): void => {
  if (!jti) return;
  const fallbackExp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const expMs = expiresAtSeconds ? expiresAtSeconds * 1000 : fallbackExp;
  revokedTokenMap.set(jti, expMs);
};

export const isTokenRevoked = (jti: string | undefined): boolean => {
  if (!jti) return false;
  const expMs = revokedTokenMap.get(jti);
  if (!expMs) return false;
  if (expMs <= Date.now()) {
    revokedTokenMap.delete(jti);
    return false;
  }
  return true;
};

export const checkAccountLockout = (email: string): { locked: boolean; retryAfterMinutes: number } => {
  const key = email.trim().toLowerCase();
  const record = loginAttemptMap.get(key);
  if (!record || !record.lockedUntil) {
    return { locked: false, retryAfterMinutes: 0 };
  }

  const remainingMs = record.lockedUntil - Date.now();
  if (remainingMs <= 0) {
    loginAttemptMap.delete(key);
    return { locked: false, retryAfterMinutes: 0 };
  }

  return {
    locked: true,
    retryAfterMinutes: Math.max(1, Math.ceil(remainingMs / 60000)),
  };
};

export const recordFailedLogin = (
  email: string,
): { lockedNow: boolean; remainingAttempts: number; retryAfterMinutes: number } => {
  const key = email.trim().toLowerCase();
  const now = Date.now();
  const existing = loginAttemptMap.get(key);

  if (!existing || now - existing.firstFailureAt > ATTEMPT_WINDOW_MS) {
    loginAttemptMap.set(key, {
      failures: 1,
      firstFailureAt: now,
      lockedUntil: null,
    });
    return {
      lockedNow: false,
      remainingAttempts: MAX_FAILED_ATTEMPTS - 1,
      retryAfterMinutes: 0,
    };
  }

  const failures = existing.failures + 1;
  if (failures >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = now + LOCKOUT_DURATION_MS;
    loginAttemptMap.set(key, {
      failures,
      firstFailureAt: existing.firstFailureAt,
      lockedUntil,
    });
    return {
      lockedNow: true,
      remainingAttempts: 0,
      retryAfterMinutes: Math.ceil(LOCKOUT_DURATION_MS / 60000),
    };
  }

  loginAttemptMap.set(key, {
    failures,
    firstFailureAt: existing.firstFailureAt,
    lockedUntil: null,
  });

  return {
    lockedNow: false,
    remainingAttempts: MAX_FAILED_ATTEMPTS - failures,
    retryAfterMinutes: 0,
  };
};

export const clearFailedLogins = (email: string): void => {
  loginAttemptMap.delete(email.trim().toLowerCase());
};
