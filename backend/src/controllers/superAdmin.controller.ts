import { Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { NotFoundError } from '../utils/AppError';
import { ActivateTenantInput, ToggleTenantStatusInput } from '../schemas';

export const getPlatformStats = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const [totalStores, activeStores, trialStores, suspendedStores, totalCashiers, allOrders, subRevenue] =
      await Promise.all([
        prisma.store.count(),
        prisma.store.count({ where: { status: 'ACTIVE' } }),
        prisma.store.count({ where: { status: 'TRIAL' } }),
        prisma.store.count({ where: { status: 'SUSPENDED' } }),
        prisma.user.count({ where: { role: 'CASHIER', isActive: true } }),
        prisma.salesOrder.aggregate({
          where: { status: 'COMPLETED' },
          _sum: { grandTotal: true },
          _count: { id: true },
        }),
        prisma.subscription.aggregate({
          where: { status: 'APPROVED' },
          _sum: { amount: true },
        }),
      ]);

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

export const getPlatformRevenueTrends = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const months = Math.min(parseInt((req.query.months as string) || '6', 10), 12);
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

    const [subscriptions, orders] = await Promise.all([
      prisma.subscription.findMany({
        where: {
          status: 'APPROVED',
          createdAt: { gte: startDate },
        },
        select: { amount: true, createdAt: true },
      }),
      prisma.salesOrder.findMany({
        where: {
          status: 'COMPLETED',
          createdAt: { gte: startDate },
        },
        select: { grandTotal: true, createdAt: true },
      }),
    ]);

    const monthBuckets: Record<string, { month: string; label: string; subscriptionRevenue: number; gmv: number; renewals: number }> = {};

    for (let i = 0; i < months; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
      monthBuckets[key] = { month: key, label, subscriptionRevenue: 0, gmv: 0, renewals: 0 };
    }

    for (const sub of subscriptions) {
      const key = `${sub.createdAt.getFullYear()}-${String(sub.createdAt.getMonth() + 1).padStart(2, '0')}`;
      if (monthBuckets[key]) {
        monthBuckets[key].subscriptionRevenue += sub.amount;
        monthBuckets[key].renewals += 1;
      }
    }

    for (const ord of orders) {
      const key = `${ord.createdAt.getFullYear()}-${String(ord.createdAt.getMonth() + 1).padStart(2, '0')}`;
      if (monthBuckets[key]) {
        monthBuckets[key].gmv += ord.grandTotal;
      }
    }

    res.json({ success: true, data: Object.values(monthBuckets) });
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

    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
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
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            amount: true,
            paymentMethod: true,
            paymentReference: true,
            createdAt: true,
          },
        },
      },
    });

    res.json({ success: true, data: stores });
  } catch (err) {
    next(err);
  }
};

export const getTenantDetails = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = req.params.id as string;

    const store = await prisma.store.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            users: true,
            products: true,
            salesOrders: true,
          },
        },
        users: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            user: { select: { name: true, email: true } },
          },
        },
      },
    });

    if (!store) throw NotFoundError('Store tenant');

    const gmvAggregate = await prisma.salesOrder.aggregate({
      where: { storeId: id, status: 'COMPLETED' },
      _sum: { grandTotal: true },
      _count: { id: true },
    });

    res.json({
      success: true,
      data: {
        ...store,
        completedGMV: gmvAggregate._sum.grandTotal || 0,
        completedOrdersCount: gmvAggregate._count.id || 0,
      },
    });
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
    const feeAmount = amountPaid ?? (subscriptionMonths ? subscriptionMonths * 800.0 : 800.0);
    const billingCycle = durationDays >= 360 ? 'ANNUAL' : 'MONTHLY';

    // Extend from current expiration if still in the future, otherwise start from today
    const now = new Date();
    const baseDate =
      store.subscriptionExpiresAt && store.subscriptionExpiresAt > now
        ? new Date(store.subscriptionExpiresAt)
        : now;
    const expiresAt = new Date(baseDate);
    expiresAt.setDate(expiresAt.getDate() + durationDays);

    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.store.update({
        where: { id },
        data: {
          status: 'ACTIVE',
          subscriptionExpiresAt: expiresAt,
        },
      });

      await tx.subscription.create({
        data: {
          storeId: id,
          amount: feeAmount,
          billingCycle,
          paymentMethod: paymentMethod || 'TELEBIRR',
          paymentReference: paymentReference || undefined,
          status: 'APPROVED',
          periodStart: baseDate,
          periodEnd: expiresAt,
          notes:
            notes ||
            `Subscription activated for ${durationDays} days via ${paymentMethod || 'TELEBIRR'}`,
        },
      });

      await tx.auditLog.create({
        data: {
          storeId: id,
          userId: req.user?.id,
          action: 'TENANT_SUBSCRIPTION_ACTIVATED',
          entityType: 'Store',
          entityId: id,
          payloadJson: JSON.stringify({
            durationDays,
            amountPaid: feeAmount,
            paymentMethod: paymentMethod || 'TELEBIRR',
            paymentReference: paymentReference || null,
            expiresAt: expiresAt.toISOString(),
          }),
        },
      });

      return s;
    });

    res.json({
      success: true,
      message: `Store "${store.name}" activated for ${durationDays} days (until ${expiresAt.toLocaleDateString()}).`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};

export const toggleTenantStatus = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { reason } = (req.body || {}) as ToggleTenantStatusInput;
    const store = await prisma.store.findUnique({ where: { id } });

    if (!store) throw NotFoundError('Store');

    const newStatus = store.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';

    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.store.update({
        where: { id },
        data: { status: newStatus },
      });

      await tx.auditLog.create({
        data: {
          storeId: id,
          userId: req.user?.id,
          action: newStatus === 'SUSPENDED' ? 'TENANT_SUSPENDED' : 'TENANT_REACTIVATED',
          entityType: 'Store',
          entityId: id,
          payloadJson: JSON.stringify({
            previousStatus: store.status,
            newStatus,
            reason: reason || null,
          }),
        },
      });

      return s;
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
