import { Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../utils/AppError';

interface DateRangeResult {
  startDate: Date;
  endDate: Date;
  daysSpan: number;
}

const resolveDateRange = (
  query: Record<string, any>,
  defaultDays: number,
): DateRangeResult => {
  const fromParam = typeof query.from === 'string' && query.from.trim() ? query.from.trim() : null;
  const toParam = typeof query.to === 'string' && query.to.trim() ? query.to.trim() : null;

  if (fromParam || toParam) {
    const startDate = fromParam ? new Date(fromParam) : new Date();
    if (!fromParam) startDate.setDate(startDate.getDate() - defaultDays);
    if (isNaN(startDate.getTime())) {
      throw new AppError('Invalid "from" date parameter', 400, 'INVALID_DATE_RANGE');
    }
    startDate.setHours(0, 0, 0, 0);

    const endDate = toParam ? new Date(toParam) : new Date();
    if (isNaN(endDate.getTime())) {
      throw new AppError('Invalid "to" date parameter', 400, 'INVALID_DATE_RANGE');
    }
    endDate.setHours(23, 59, 59, 999);

    if (startDate > endDate) {
      throw new AppError('"from" date must be earlier than or equal to "to" date', 400, 'INVALID_DATE_RANGE');
    }

    const diffMs = endDate.getTime() - startDate.getTime();
    const daysSpan = Math.min(365, Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24))));
    return { startDate, endDate, daysSpan };
  }

  const days = Math.min(365, Math.max(1, parseInt((query.days as string) || String(defaultDays), 10) || defaultDays));
  const endDate = new Date();
  endDate.setHours(23, 59, 59, 999);

  const startDate = new Date();
  if (days > 1) {
    startDate.setDate(startDate.getDate() - (days - 1));
  }
  startDate.setHours(0, 0, 0, 0);

  return { startDate, endDate, daysSpan: days };
};

export const getDashboardKPIs = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const { startDate, endDate, daysSpan } = resolveDateRange(req.query, 1);

    const orders = await prisma.salesOrder.findMany({
      where: {
        storeId,
        status: 'COMPLETED',
        createdAt: { gte: startDate, lte: endDate },
      },
      include: { items: true },
    });

    let todayGrossSales = 0;
    let todayDiscounts = 0;
    let todayCOGS = 0;

    for (const order of orders) {
      todayGrossSales += order.grandTotal;
      todayDiscounts += order.discountAmount;
      for (const item of order.items) {
        todayCOGS += item.unitCost * item.quantity;
      }
    }

    const todayNetProfit = Math.max(0, todayGrossSales - todayCOGS);
    const todayOrdersCount = orders.length;
    const averageOrderValue = todayOrdersCount > 0 ? todayGrossSales / todayOrdersCount : 0;
    const profitMargin = todayGrossSales > 0 ? (todayNetProfit / todayGrossSales) * 100 : 0;

    const allActiveProducts = await prisma.product.findMany({
      where: { storeId, isActive: true },
      select: { id: true, currentStock: true, lowStockThreshold: true },
    });

    const lowStockCount = allActiveProducts.filter((p) => p.currentStock <= p.lowStockThreshold).length;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const soldProductIds = await prisma.saleItem.findMany({
      where: {
        order: {
          storeId,
          status: 'COMPLETED',
          createdAt: { gte: thirtyDaysAgo },
        },
      },
      select: { productId: true },
      distinct: ['productId'],
    });

    const soldSet = new Set(soldProductIds.map((s) => s.productId));
    const deadStockCount = allActiveProducts.filter((p) => !soldSet.has(p.id)).length;

    res.json({
      success: true,
      data: {
        todayGrossSales,
        todayDiscounts,
        todayCOGS,
        todayNetProfit,
        profitMargin: Math.round(profitMargin * 10) / 10,
        todayOrdersCount,
        averageOrderValue: Math.round(averageOrderValue * 100) / 100,
        lowStockCount,
        deadStockCount,
        periodDays: daysSpan,
        from: startDate.toISOString(),
        to: endDate.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getSalesTrends = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const { startDate, endDate, daysSpan } = resolveDateRange(req.query, 7);

    const orders = await prisma.salesOrder.findMany({
      where: {
        storeId,
        status: 'COMPLETED',
        createdAt: { gte: startDate, lte: endDate },
      },
      include: { items: true },
      orderBy: { createdAt: 'asc' },
    });

    const trendMap: Record<string, { date: string; revenue: number; cogs: number; profit: number; orders: number }> = {};

    for (let i = 0; i < daysSpan; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      trendMap[key] = { date: key, revenue: 0, cogs: 0, profit: 0, orders: 0 };
    }

    for (const order of orders) {
      const key = order.createdAt.toISOString().slice(0, 10);
      if (trendMap[key]) {
        trendMap[key].revenue += order.grandTotal;
        trendMap[key].orders += 1;
        let orderCOGS = 0;
        for (const item of order.items) {
          orderCOGS += item.unitCost * item.quantity;
        }
        trendMap[key].cogs += orderCOGS;
        trendMap[key].profit += Math.max(0, order.grandTotal - orderCOGS);
      }
    }

    res.json({ success: true, data: Object.values(trendMap) });
  } catch (err) {
    next(err);
  }
};

export const getTopProducts = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const { startDate, endDate } = resolveDateRange(req.query, 30);
    const limit = Math.min(parseInt((req.query.limit as string) || '10', 10), 50);

    const saleItems = await prisma.saleItem.groupBy({
      by: ['productId', 'productName'],
      where: {
        order: {
          storeId,
          status: 'COMPLETED',
          createdAt: { gte: startDate, lte: endDate },
        },
      },
      _sum: {
        quantity: true,
        lineTotal: true,
      },
      orderBy: {
        _sum: {
          lineTotal: 'desc',
        },
      },
      take: limit,
    });

    const topList = saleItems.map((item) => ({
      productId: item.productId,
      name: item.productName,
      unitsSold: item._sum.quantity || 0,
      totalRevenue: item._sum.lineTotal || 0,
    }));

    res.json({ success: true, data: topList });
  } catch (err) {
    next(err);
  }
};

export const getLowStockItems = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const products = await prisma.product.findMany({
      where: {
        storeId,
        isActive: true,
      },
      orderBy: { currentStock: 'asc' },
    });

    const lowStock = products.filter((p) => p.currentStock <= p.lowStockThreshold);
    res.json({ success: true, data: lowStock });
  } catch (err) {
    next(err);
  }
};

export const getDeadStockItems = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const days = parseInt((req.query.days as string) || '30', 10);
    const thresholdDate = new Date();
    thresholdDate.setDate(thresholdDate.getDate() - days);

    const allProducts = await prisma.product.findMany({
      where: { storeId, isActive: true },
    });

    const soldItems = await prisma.saleItem.findMany({
      where: {
        order: {
          storeId,
          status: 'COMPLETED',
          createdAt: { gte: thresholdDate },
        },
      },
      select: { productId: true },
      distinct: ['productId'],
    });

    const activeSet = new Set(soldItems.map((s) => s.productId));
    const deadStock = allProducts.filter((p) => !activeSet.has(p.id));

    res.json({ success: true, data: deadStock });
  } catch (err) {
    next(err);
  }
};

export const getStaffPerformance = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const hasDateFilter = Boolean(req.query.from || req.query.to || req.query.days);
    const range = hasDateFilter ? resolveDateRange(req.query, 30) : null;

    const [staffMembers, groupedSales] = await Promise.all([
      prisma.user.findMany({
        where: { storeId },
        select: { id: true, name: true, email: true, role: true },
      }),
      prisma.salesOrder.groupBy({
        by: ['cashierId'],
        where: {
          storeId,
          status: 'COMPLETED',
          ...(range ? { createdAt: { gte: range.startDate, lte: range.endDate } } : {}),
        },
        _sum: { grandTotal: true },
        _count: { id: true },
      }),
    ]);

    const statsMap = new Map(
      groupedSales.map((row) => [
        row.cashierId,
        {
          ordersCount: row._count.id,
          totalRevenue: row._sum.grandTotal || 0,
        },
      ]),
    );

    const staffStats = staffMembers.map((member) => {
      const stats = statsMap.get(member.id) || { ordersCount: 0, totalRevenue: 0 };
      return {
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        ordersCount: stats.ordersCount,
        totalRevenue: stats.totalRevenue,
        averageTicket: stats.ordersCount > 0 ? stats.totalRevenue / stats.ordersCount : 0,
      };
    });

    res.json({ success: true, data: staffStats });
  } catch (err) {
    next(err);
  }
};
