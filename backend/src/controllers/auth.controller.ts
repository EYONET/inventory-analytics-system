import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../config/prisma';
import { signToken } from '../utils/jwt';
import { AppError, ConflictError, NotFoundError } from '../utils/AppError';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  LoginInput,
  RegisterStoreInput,
  ChangePasswordInput,
} from '../schemas';

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body as LoginInput;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { store: true },
    });

    if (!user || !user.isActive) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (user.role !== 'SUPER_ADMIN' && user.store?.status === 'SUSPENDED') {
      throw new AppError(
        'Your store account is suspended. Please contact support or renew your subscription.',
        403,
        'STORE_SUSPENDED',
      );
    }

    const token = signToken({
      id: user.id,
      email: user.email,
      role: user.role,
      storeId: user.storeId,
      name: user.name,
    });

    res.json({
      success: true,
      data: {
        token,
        user: {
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
        },
      },
    });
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
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        storeId: user.storeId,
        store: user.store,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const registerStore = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const data = req.body as RegisterStoreInput;

    const existing = await prisma.user.findUnique({ where: { email: data.email } });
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
          email: data.email,
          phone: data.phone,
          passwordHash,
          role: 'STORE_ADMIN',
          storeId: store.id,
        },
      });

      return { store, user };
    });

    const token = signToken({
      id: result.user.id,
      email: result.user.email,
      role: result.user.role,
      storeId: result.store.id,
      name: result.user.name,
    });

    res.status(201).json({
      success: true,
      data: {
        token,
        store: result.store,
        user: {
          id: result.user.id,
          name: result.user.name,
          email: result.user.email,
          role: result.user.role,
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
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    next(err);
  }
};
