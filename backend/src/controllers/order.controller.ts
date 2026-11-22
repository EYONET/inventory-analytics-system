import { Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError, NotFoundError } from '../utils/AppError';
import { CheckoutInput, VoidOrderInput } from '../schemas';

export const checkout = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    const cashierId = req.user?.id;
    if (!storeId || !cashierId) throw new AppError('Store tenant or cashier context missing', 400, 'NO_TENANT');

    const data = req.body as CheckoutInput;

    // 1. Verify all products belong to this store and are active
    const productIds = data.items.map((i) => i.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, storeId, isActive: true },
    });

    if (products.length !== productIds.length) {
      throw new AppError(
        'One or more items in the cart do not belong to this store or are discontinued',
        400,
        'INVALID_CART_ITEMS',
      );
    }

    const productMap = new Map(products.map((p) => [p.id, p]));

    // 2. Pre-checkout stock availability check
    for (const item of data.items) {
      const prod = productMap.get(item.productId)!;
      if (prod.currentStock < item.quantity) {
        throw new AppError(
          `Insufficient stock for "${prod.name}". Available: ${prod.currentStock}, Requested: ${item.quantity}`,
          400,
          'INSUFFICIENT_STOCK',
        );
      }
    }

    // 3. Discount ceiling enforcement (Max 35% for cashiers without manager override)
    let originalSubtotal = 0;
    let totalLineDiscounts = 0;
    for (const item of data.items) {
      const prod = productMap.get(item.productId)!;
      originalSubtotal += prod.sellingPrice * item.quantity;
      totalLineDiscounts += item.lineDiscount;
    }

    const totalDiscounts = totalLineDiscounts + data.discountAmount;
    if (originalSubtotal > 0 && req.user?.role === 'CASHIER') {
      const discountPercentage = (totalDiscounts / originalSubtotal) * 100;
      if (discountPercentage > 35) {
        throw new AppError(
          `Total discount (${discountPercentage.toFixed(1)}%) exceeds the maximum cashier limit of 35%. Manager authorization required.`,
          400,
          'EXCESSIVE_DISCOUNT',
        );
      }
    }

    // 4. Calculate final lines and totals
    let calculatedSubtotal = 0;
    const saleItemsData = data.items.map((item) => {
      const prod = productMap.get(item.productId)!;
      const lineSubtotal = prod.sellingPrice * item.quantity;
      const lineTotal = Math.max(0, lineSubtotal - item.lineDiscount);
      calculatedSubtotal += lineTotal;
      return {
        productId: prod.id,
        productName: prod.name,
        quantity: item.quantity,
        unitPrice: prod.sellingPrice,
        unitCost: prod.currentCostPrice, // SNAPSHOT HISTORICAL COGS
        lineDiscount: item.lineDiscount,
        lineTotal,
      };
    });

    const grandTotal = Math.max(0, calculatedSubtotal - data.discountAmount + data.taxAmount);
    const totalPaid = data.payments.reduce((acc, p) => acc + p.amount, 0);

    if (Math.abs(totalPaid - grandTotal) > 0.05) {
      throw new AppError(
        `Payment amount (${totalPaid.toFixed(2)} ETB) does not match order grand total (${grandTotal.toFixed(2)} ETB)`,
        400,
        'PAYMENT_MISMATCH',
      );
    }

    // 5. ATOMIC PRISMA TRANSACTION
    const result = await prisma.$transaction(async (tx) => {
      // Store-specific formatted sequential receipt number (e.g. BOLE-2026-00042)
      const store = await tx.store.findUnique({
        where: { id: storeId },
        select: { name: true },
      });

      const rawPrefix = (store?.name || 'STORE')
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 4)
        .toUpperCase();
      const storePrefix = rawPrefix.length >= 2 ? rawPrefix : 'STR';

      const currentYear = new Date().getFullYear();
      const yearStart = new Date(currentYear, 0, 1);
      const ordersCountThisYear = await tx.salesOrder.count({
        where: { storeId, createdAt: { gte: yearStart } },
      });

      const sequence = String(ordersCountThisYear + 1).padStart(5, '0');
      let receiptNumber = `${storePrefix}-${currentYear}-${sequence}`;

      // In the rare event of sequence collision under concurrent writes, append random salt
      const existing = await tx.salesOrder.findFirst({
        where: { storeId, receiptNumber },
        select: { id: true },
      });
      if (existing) {
        receiptNumber = `${storePrefix}-${currentYear}-${sequence}-${Math.floor(10 + Math.random() * 90)}`;
      }

      // Create Sales Order
      const order = await tx.salesOrder.create({
        data: {
          storeId,
          receiptNumber,
          cashierId,
          subtotal: calculatedSubtotal,
          discountAmount: data.discountAmount,
          taxAmount: data.taxAmount,
          grandTotal,
          notes: data.notes,
        },
      });

      // Create Line Items
      await tx.saleItem.createMany({
        data: saleItemsData.map((item) => ({ ...item, orderId: order.id })),
      });

      // Create Payments
      await tx.payment.createMany({
        data: data.payments.map((p) => ({
          orderId: order.id,
          paymentMethod: p.paymentMethod,
          amount: p.amount,
          tendered: p.tendered,
          changeGiven: p.changeGiven,
          referenceCode: p.referenceCode,
        })),
      });

      // Deduct inventory & create immutable StockMovement ledger entries
      for (const item of data.items) {
        const prod = productMap.get(item.productId)!;
        await tx.stockMovement.create({
          data: {
            storeId,
            productId: item.productId,
            movementType: 'SALE',
            quantityDelta: -item.quantity,
            unitCostAtTime: prod.currentCostPrice,
            referenceId: order.id,
            notes: `Sold on Receipt #${receiptNumber}`,
          },
        });

        await tx.product.update({
          where: { id: item.productId },
          data: { currentStock: { decrement: item.quantity } },
        });
      }

      return order;
    });

    // 6. Return populated receipt to POS client
    const fullReceipt = await prisma.salesOrder.findUnique({
      where: { id: result.id },
      include: {
        cashier: { select: { name: true, email: true } },
        items: true,
        payments: true,
        store: { select: { name: true, phone: true, address: true, currency: true } },
      },
    });

    res.status(201).json({ success: true, data: fullReceipt });
  } catch (err) {
    next(err);
  }
};

export const getOrders = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const {
      receipt,
      search,
      cashierId,
      status,
      paymentMethod,
      from,
      to,
      limit = '50',
      page = '1',
    } = req.query;

    const take = Math.min(parseInt(limit as string, 10), 200);
    const skip = (parseInt(page as string, 10) - 1) * take;

    const where: any = { storeId };

    // Status filter
    if (status && typeof status === 'string' && status !== 'ALL') {
      where.status = status;
    }

    // Cashier filter
    if (cashierId && typeof cashierId === 'string') {
      where.cashierId = cashierId;
    }

    // Search query (receipt number or customer notes)
    const searchTerm = (search || receipt) as string | undefined;
    if (searchTerm && typeof searchTerm === 'string') {
      where.OR = [
        { receiptNumber: { contains: searchTerm, mode: 'insensitive' } },
        { notes: { contains: searchTerm, mode: 'insensitive' } },
      ];
    }

    // Date range filter
    if (from || to) {
      where.createdAt = {};
      if (from && typeof from === 'string') {
        where.createdAt.gte = new Date(from);
      }
      if (to && typeof to === 'string') {
        const toDate = new Date(to);
        toDate.setHours(23, 59, 59, 999);
        where.createdAt.lte = toDate;
      }
    }

    // Payment method filter
    if (paymentMethod && typeof paymentMethod === 'string' && paymentMethod !== 'ALL') {
      where.payments = {
        some: {
          paymentMethod: paymentMethod as any,
        },
      };
    }

    const [orders, total, grossAggregate] = await prisma.$transaction([
      prisma.salesOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
        include: {
          cashier: { select: { name: true, email: true } },
          items: true,
          payments: true,
        },
      }),
      prisma.salesOrder.count({ where }),
      prisma.salesOrder.aggregate({
        where,
        _sum: { grandTotal: true },
      }),
    ]);

    res.json({
      success: true,
      data: orders,
      meta: {
        total,
        page: parseInt(page as string, 10),
        limit: take,
        pages: Math.ceil(total / take) || 1,
        totalGrossRevenue: grossAggregate._sum.grandTotal || 0,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getOrderReceipt = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const id = req.params.id as string;

    const order = await prisma.salesOrder.findFirst({
      where: {
        id,
        storeId,
      },
      include: {
        cashier: { select: { name: true, email: true } },
        items: true,
        payments: true,
        store: { select: { name: true, phone: true, address: true, currency: true } },
      },
    });

    if (!order) throw NotFoundError('Sales Order');

    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
};

export const voidOrder = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const id = req.params.id as string;
    const { reason } = req.body as VoidOrderInput;

    const order = await prisma.salesOrder.findFirst({
      where: { id, storeId },
      include: { items: true },
    });

    if (!order) throw NotFoundError('Sales Order');

    if (order.status === 'VOID') {
      throw new AppError('This order has already been voided', 400, 'ALREADY_VOIDED');
    }

    const voidedOrder = await prisma.$transaction(async (tx) => {
      // 1. Mark order as VOID
      const updated = await tx.salesOrder.update({
        where: { id },
        data: {
          status: 'VOID',
          notes: order.notes
            ? `${order.notes} | VOIDED: ${reason} (by ${req.user?.name || 'Staff'})`
            : `VOIDED: ${reason} (by ${req.user?.name || 'Staff'})`,
        },
        include: {
          cashier: { select: { name: true, email: true } },
          items: true,
          payments: true,
        },
      });

      // 2. Return inventory back to stock & log stock movements
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            currentStock: { increment: item.quantity },
          },
        });

        await tx.stockMovement.create({
          data: {
            storeId,
            productId: item.productId,
            movementType: 'RETURN',
            quantityDelta: item.quantity,
            unitCostAtTime: item.unitCost,
            referenceId: order.id,
            notes: `Restored from voided Order #${order.receiptNumber}: ${reason}`,
          },
        });
      }

      return updated;
    });

    res.json({
      success: true,
      message: `Order #${order.receiptNumber} successfully voided and inventory restored.`,
      data: voidedOrder,
    });
  } catch (err) {
    next(err);
  }
};
