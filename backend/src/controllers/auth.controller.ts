import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../config/prisma';
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../utils/jwt';
import {
  checkAccountLockout,
  clearFailedLogins,
  isTokenRevoked,
  recordFailedLogin,
  revokeTokenId,
} from '../utils/authSecurity';
import { AppError, ConflictError, NotFoundError } from '../utils/AppError';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  LoginInput,
  RegisterStoreInput,
  ChangePasswordInput,
} from '../schemas';

const formatUserResponse = (user: any) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone,
  storeId: user.storeId,
  store: user.store
    ? {
        id: user.store.id,
        name: user.store.name,
        currency: user.store.currency,
        status: user.store.status,
        trialEndsAt: user.store.trialEndsAt,
        subscriptionExpiresAt: user.store.subscriptionExpiresAt,
      }
    : null,
});

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body as LoginInput;

    const lockout = checkAccountLockout(email);
    if (lockout.locked) {
      throw new AppError(
        `Account temporarily locked after 5 failed login attempts. Try again in ${lockout.retryAfterMinutes} minute(s).`,
        423,
        'ACCOUNT_LOCKED',
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { store: true },
    });

    if (!user || !user.isActive) {
      const failState = recordFailedLogin(email);
      if (failState.lockedNow) {
        throw new AppError(
          `Too many failed attempts. Account locked for ${failState.retryAfterMinutes} minutes.`,
          423,
          'ACCOUNT_LOCKED',
        );
      }
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      const failState = recordFailedLogin(email);
      if (failState.lockedNow) {
        await prisma.auditLog
          .create({
            data: {
              storeId: user.storeId,
              userId: user.id,
              action: 'AUTH_ACCOUNT_LOCKED',
              entityType: 'User',
              entityId: user.id,
              payloadJson: JSON.stringify({ email: user.email, lockMinutes: failState.retryAfterMinutes }),
            },
          })
          .catch(() => {});

        throw new AppError(
          `Too many failed attempts. Account locked for ${failState.retryAfterMinutes} minutes.`,
          423,
          'ACCOUNT_LOCKED',
        );
      }

      throw new AppError(
        `Invalid email or password (${failState.remainingAttempts} attempt(s) remaining before lockout)`,
        401,
        'INVALID_CREDENTIALS',
      );
    }

    if (user.role !== 'SUPER_ADMIN' && user.store?.status === 'SUSPENDED') {
      throw new AppError(
        'Your store account is suspended. Please contact support or renew your subscription.',
        403,
        'STORE_SUSPENDED',
      );
    }

    clearFailedLogins(email);

    const claims = {
      id: user.id,
      email: user.email,
      role: user.role,
      storeId: user.storeId,
      name: user.name,
    };

    const token = signAccessToken(claims);
    const refreshToken = signRefreshToken(claims);

    res.json({
      success: true,
      data: {
        token,
        refreshToken,
        user: formatUserResponse(user),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const refreshSession = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { refreshToken } = req.body as { refreshToken: string };

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw new AppError('Invalid or expired refresh token. Please log in again.', 401, 'INVALID_REFRESH_TOKEN');
    }

    if (isTokenRevoked(payload.jti)) {
      throw new AppError('Refresh token has been revoked. Please log in again.', 401, 'TOKEN_REVOKED');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      include: { store: true },
    });

    if (!user || !user.isActive) {
      throw new AppError('User account is inactive or missing', 401, 'ACCOUNT_INACTIVE');
    }

    if (user.role !== 'SUPER_ADMIN' && user.store?.status === 'SUSPENDED') {
      throw new AppError('Store account is suspended', 403, 'STORE_SUSPENDED');
    }

    // Rotate refresh token: revoke the used refresh token immediately
    revokeTokenId(payload.jti, payload.exp);

    const claims = {
      id: user.id,
      email: user.email,
      role: user.role,
      storeId: user.storeId,
      name: user.name,
    };

    const newAccessToken = signAccessToken(claims);
    const newRefreshToken = signRefreshToken(claims);

    res.json({
      success: true,
      data: {
        token: newAccessToken,
        refreshToken: newRefreshToken,
        user: formatUserResponse(user),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const logout = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // 1. Revoke current access token if present
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const accessPayload = verifyAccessToken(authHeader.split(' ')[1]);
        revokeTokenId(accessPayload.jti, accessPayload.exp);
      } catch {
        // Already expired or invalid — safe to ignore
      }
    }

    // 2. Revoke refresh token if passed in body
    const { refreshToken } = (req.body || {}) as { refreshToken?: string };
    if (refreshToken) {
      try {
        const refreshPayload = verifyRefreshToken(refreshToken);
        revokeTokenId(refreshPayload.jti, refreshPayload.exp);
      } catch {
        // Safe to ignore
      }
    }

    res.json({ success: true, message: 'Signed out and session tokens revoked.' });
  } catch (err) {
    next(err);
  }
};

export const me = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { store: true },
    });

    if (!user) throw NotFoundError('User');

    res.json({
      success: true,
      data: formatUserResponse(user),
    });
  } catch (err) {
    next(err);
  }
};

export const registerStore = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const data = req.body as RegisterStoreInput;
    const normalizedEmail = data.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) throw ConflictError('An account with this email already exists');

    const slug =
      data.storeName
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      Math.floor(1000 + Math.random() * 9000);

    const passwordHash = await bcrypt.hash(data.password, 12);
    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + 14);

    const result = await prisma.$transaction(async (tx) => {
      const store = await tx.store.create({
        data: {
          name: data.storeName,
          slug,
          phone: data.phone,
          address: data.address,
          currency: 'ETB',
          status: 'TRIAL',
          trialEndsAt,
        },
      });

      const user = await tx.user.create({
        data: {
          name: data.ownerName,
          email: normalizedEmail,
          phone: data.phone,
          passwordHash,
          role: 'STORE_ADMIN',
          storeId: store.id,
        },
      });

      return { store, user };
    });

    const claims = {
      id: result.user.id,
      email: result.user.email,
      role: result.user.role,
      storeId: result.store.id,
      name: result.user.name,
    };

    const token = signAccessToken(claims);
    const refreshToken = signRefreshToken(claims);

    res.status(201).json({
      success: true,
      data: {
        token,
        refreshToken,
        store: result.store,
        user: {
          id: result.user.id,
          name: result.user.name,
          email: result.user.email,
          role: result.user.role,
          storeId: result.store.id,
          store: result.store,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

export const changePassword = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');

    const { currentPassword, newPassword } = req.body as ChangePasswordInput;

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) throw NotFoundError('User');

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      }),
      prisma.auditLog.create({
        data: {
          storeId: user.storeId,
          userId: user.id,
          action: 'AUTH_PASSWORD_CHANGED',
          entityType: 'User',
          entityId: user.id,
        },
      }),
    ]);

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    next(err);
  }
};
