import { Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError, NotFoundError } from '../utils/AppError';
import { ActivateTenantInput } from '../schemas';

export const getPlatformStats = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const totalStores = await prisma.store.count();
    const activeStores = await prisma.store.count({ where: { status: 'ACTIVE' } });
    const trialStores = await prisma.store.count({ where: { status: 'TRIAL' } });
    const suspendedStores = await prisma.store.count({ where: { status: 'SUSPENDED' } });

    const totalCashiers = await prisma.user.count({ where: { role: 'CASHIER' } });

    // Platform-wide GMV (Gross Merchandise Volume)
    const allOrders = await prisma.salesOrder.aggregate({
      _sum: { grandTotal: true },
      _count: { id: true },
    });

    // Total subscription revenue collected
    const subRevenue = await prisma.subscription.aggregate({
      where: { status: 'APPROVED' },
      _sum: { amount: true },
    });

    res.json({
      success: true,
      data: {
        totalStores,
        activeStores,
        trialStores,
        suspendedStores,
        totalCashiers,
        platformGMV: allOrders._sum.grandTotal || 0,
        totalOrdersProcessed: allOrders._count.id || 0,
        subscriptionRevenueETB: subRevenue._sum.amount || 0,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getAllTenants = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { search, status } = req.query;

    const where: any = {};
    if (status && typeof status === 'string' && status !== 'ALL') {
      where.status = status;
    }

    if (search && typeof search === 'string') {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }

    const stores = await prisma.store.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            users: true,
            products: true,
            salesOrders: true,
          },
        },
      },
    });

    res.json({ success: true, data: stores });
  } catch (err) {
    next(err);
  }
};

export const activateTenant = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { days, subscriptionMonths, notes, paymentReference, paymentMethod, amountPaid } =
      req.body as ActivateTenantInput;

    const store = await prisma.store.findUnique({ where: { id } });
    if (!store) throw NotFoundError('Store tenant');

    const durationDays = days || (subscriptionMonths ? subscriptionMonths * 30 : 30);
    const feeAmount = amountPaid || (subscriptionMonths ? subscriptionMonths * 800.0 : 800.0);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + durationDays);

    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.store.update({
        where: { id },
        data: {
          status: 'ACTIVE',
          subscriptionExpiresAt: expiresAt,
        },
      });

      // Record approved subscription entry
      await tx.subscription.create({
        data: {
          storeId: id,
          amount: feeAmount,
          billingCycle: 'MONTHLY',
          paymentMethod: paymentMethod || 'TELEBIRR',
          status: 'APPROVED',
          periodStart: new Date(),
          periodEnd: expiresAt,
          notes: notes || `Activated for ${durationDays} days. Ref: ${paymentReference || 'N/A'}`,
        },
      });

      return s;
    });

    res.json({
      success: true,
      message: `Store "${store.name}" successfully activated for ${durationDays} days.`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};

export const toggleTenantStatus = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = req.params.id as string;
    const store = await prisma.store.findUnique({ where: { id } });

    if (!store) throw NotFoundError('Store');

    const newStatus = store.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const updated = await prisma.store.update({
      where: { id },
      data: { status: newStatus },
    });

    res.json({
      success: true,
      message: `Store "${store.name}" status updated to ${newStatus}.`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};
