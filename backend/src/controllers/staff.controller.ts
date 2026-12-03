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

    const [staff, salesByCashier] = await Promise.all([
      prisma.user.findMany({
        where: { storeId },
        select: STAFF_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.salesOrder.groupBy({
        by: ['cashierId'],
        where: { storeId, status: 'COMPLETED' },
        _count: { id: true },
        _sum: { grandTotal: true },
      }),
    ]);

    const statsMap = new Map(
      salesByCashier.map((row) => [
        row.cashierId,
        {
          ordersCount: row._count.id,
          totalRevenue: row._sum.grandTotal || 0,
        },
      ]),
    );

    const enrichedStaff = staff.map((member) => {
      const stats = statsMap.get(member.id) || { ordersCount: 0, totalRevenue: 0 };
      return {
        ...member,
        ordersCount: stats.ordersCount,
        totalRevenue: stats.totalRevenue,
        averageTicket: stats.ordersCount > 0 ? stats.totalRevenue / stats.ordersCount : 0,
      };
    });

    res.json({ success: true, data: enrichedStaff });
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
    const { password, ...rest } = req.body as UpdateStaffInput;

    const user = await prisma.user.findFirst({ where: { id, storeId } });
    if (!user) throw NotFoundError('Staff member');

    if (id === req.user?.id) {
      if (rest.isActive === false) {
        throw new AppError('You cannot deactivate your own active account', 400, 'SELF_MODIFICATION_FORBIDDEN');
      }
      if (rest.role && rest.role !== user.role) {
        throw new AppError('You cannot change your own role', 400, 'SELF_MODIFICATION_FORBIDDEN');
      }
    }

    const updateData: Record<string, any> = {};
    if (rest.name !== undefined) updateData.name = rest.name;
    if (rest.phone !== undefined) updateData.phone = rest.phone;
    if (rest.role !== undefined) updateData.role = rest.role;
    if (rest.isActive !== undefined) updateData.isActive = rest.isActive;
    if (password) {
      updateData.passwordHash = await bcrypt.hash(password, 12);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: updateData,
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
    if (id === req.user?.id) {
      throw new AppError('You cannot deactivate your own active account', 400, 'SELF_MODIFICATION_FORBIDDEN');
    }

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
