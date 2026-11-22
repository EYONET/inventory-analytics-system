import { Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/auth';
import { AppError, NotFoundError } from '../utils/AppError';
import { CheckoutInput } from '../schemas';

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

    // 2. Check stock availability for each item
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

    // 3. Calculate totals and snapshot COGS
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
        unitCost: prod.currentCostPrice, // ← HISTORICAL COGS SNAPSHOT
        lineDiscount: item.lineDiscount,
        lineTotal,
      };
    });

    const grandTotal = Math.max(0, calculatedSubtotal - data.discountAmount + data.taxAmount);
    const totalPaid = data.payments.reduce((acc, p) => acc + p.amount, 0);

    if (Math.abs(totalPaid - grandTotal) > 0.05) {
      throw new AppError(
        `Payment amount (${totalPaid.toFixed(2)} ETB) does not match order total (${grandTotal.toFixed(2)} ETB)`,
        400,
        'PAYMENT_MISMATCH',
      );
    }

    // 4. Generate sequential receipt number
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const receiptNumber = `RCP-${dateStr}-${randomSuffix}`;

    // 5. ATOMIC PRISMA TRANSACTION
    const result = await prisma.$transaction(async (tx) => {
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

      await tx.saleItem.createMany({
        data: saleItemsData.map((item) => ({ ...item, orderId: order.id })),
      });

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

      // Immutable stock ledger deductions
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

    // 6. Return full receipt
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

    const { receipt, limit = '50', page = '1' } = req.query;
    const take = Math.min(parseInt(limit as string, 10), 200);
    const skip = (parseInt(page as string, 10) - 1) * take;

    const where: any = { storeId };
    if (receipt && typeof receipt === 'string') {
      where.receiptNumber = { contains: receipt, mode: 'insensitive' };
    }

    const [orders, total] = await prisma.$transaction([
      prisma.salesOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
        include: {
          cashier: { select: { name: true } },
          items: true,
          payments: true,
        },
      }),
      prisma.salesOrder.count({ where }),
    ]);

    res.json({
      success: true,
      data: orders,
      meta: { total, page: parseInt(page as string, 10), limit: take, pages: Math.ceil(total / take) },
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
      where: { id, storeId },
      include: {
        cashier: { select: { name: true, email: true } },
        items: true,
        payments: true,
        store: { select: { name: true, phone: true, address: true, currency: true } },
      },
    });

    if (!order) throw NotFoundError('Receipt');

    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
};
