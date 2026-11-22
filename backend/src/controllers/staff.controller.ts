import { Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError, NotFoundError, ConflictError } from '../utils/AppError';
import { CreateStaffInput, UpdateStaffInput } from '../schemas';

const STAFF_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
};

export const getStaff = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const staff = await prisma.user.findMany({
      where: { storeId },
      select: STAFF_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: staff });
  } catch (err) {
    next(err);
  }
};

export const createStaff = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const data = req.body as CreateStaffInput;

    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) throw ConflictError('A user with this email already exists');

    const passwordHash = await bcrypt.hash(data.password, 12);

    const user = await prisma.user.create({
      data: {
        storeId,
        name: data.name,
        email: data.email,
        phone: data.phone,
        passwordHash,
        role: data.role,
      },
      select: STAFF_SELECT,
    });

    res.status(201).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};

export const updateStaff = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const id = req.params.id as string;
    const data = req.body as UpdateStaffInput;

    const user = await prisma.user.findFirst({ where: { id, storeId } });
    if (!user) throw NotFoundError('Staff member');

    const updated = await prisma.user.update({
      where: { id },
      data,
      select: STAFF_SELECT,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const toggleStaffActive = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const id = req.params.id as string;
    const user = await prisma.user.findFirst({ where: { id, storeId } });
    if (!user) throw NotFoundError('Staff member');

    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};
