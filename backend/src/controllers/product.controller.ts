import { Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AuthenticatedRequest, sanitizeProductData } from '../middleware/auth';
import { AppError, NotFoundError, ConflictError } from '../utils/AppError';
import {
  CreateProductInput,
  UpdateProductInput,
  AdjustStockInput,
} from '../schemas';

export const getProducts = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const { category, search, activeOnly } = req.query;

    const where: any = { storeId };
    if (activeOnly !== 'false') where.isActive = true;
    if (category && typeof category === 'string' && category !== 'All') {
      where.category = category;
    }
    if (search && typeof search === 'string') {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { barcode: { contains: search, mode: 'insensitive' } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    res.json({
      success: true,
      data: sanitizeProductData(products, req.user?.role),
      meta: { count: products.length },
    });
  } catch (err) {
    next(err);
  }
};

export const getProductByBarcode = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const barcode = req.params.barcode as string;

    const product = await prisma.product.findFirst({
      where: {
        storeId,
        isActive: true,
        OR: [{ barcode }, { sku: barcode }],
      },
    });

    if (!product) throw NotFoundError('Product');

    res.json({ success: true, data: sanitizeProductData(product, req.user?.role) });
  } catch (err) {
    next(err);
  }
};

export const createProduct = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const data = req.body as CreateProductInput;

    // Check unique barcode + SKU within this store
    const existing = await prisma.product.findFirst({
      where: {
        storeId,
        OR: [{ barcode: data.barcode }, { sku: data.sku }],
      },
    });

    if (existing) {
      throw ConflictError(
        existing.barcode === data.barcode
          ? 'A product with this barcode already exists in your store'
          : 'A product with this SKU already exists in your store',
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          storeId,
          name: data.name,
          sku: data.sku,
          barcode: data.barcode,
          category: data.category,
          description: data.description,
          sellingPrice: data.sellingPrice,
          currentCostPrice: data.currentCostPrice,
          currentStock: data.initialStock,
          lowStockThreshold: data.lowStockThreshold,
        },
      });

      if (data.initialStock > 0) {
        await tx.stockMovement.create({
          data: {
            storeId,
            productId: product.id,
            movementType: 'INITIAL',
            quantityDelta: data.initialStock,
            unitCostAtTime: data.currentCostPrice,
            notes: 'Initial stock intake upon product creation',
          },
        });
      }

      return product;
    });

    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

export const updateProduct = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const id = req.params.id as string;
    const data = req.body as UpdateProductInput;

    const product = await prisma.product.findFirst({ where: { id, storeId } });
    if (!product) throw NotFoundError('Product');

    const updated = await prisma.product.update({ where: { id }, data });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const adjustStock = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const id = req.params.id as string;
    const data = req.body as AdjustStockInput;

    const product = await prisma.product.findFirst({ where: { id, storeId } });
    if (!product) throw NotFoundError('Product');

    const unitCost = data.unitCost !== undefined ? data.unitCost : product.currentCostPrice;

    const result = await prisma.$transaction(async (tx) => {
      const movement = await tx.stockMovement.create({
        data: {
          storeId,
          productId: id,
          movementType: data.movementType,
          quantityDelta: data.quantityDelta,
          unitCostAtTime: unitCost,
          notes: data.notes || `Stock adjusted via ${data.movementType}`,
          referenceId: data.referenceId,
        },
      });

      const updateData: any = { currentStock: { increment: data.quantityDelta } };
      if (data.movementType === 'PURCHASE' && data.unitCost !== undefined) {
        updateData.currentCostPrice = data.unitCost;
      }

      const updatedProduct = await tx.product.update({ where: { id }, data: updateData });
      return { product: updatedProduct, movement };
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

export const deleteProduct = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const storeId = req.storeId;
    if (!storeId) throw new AppError('Store tenant context missing', 400, 'NO_TENANT');

    const id = req.params.id as string;
    const product = await prisma.product.findFirst({ where: { id, storeId } });
    if (!product) throw NotFoundError('Product');

    await prisma.product.update({ where: { id }, data: { isActive: false } });
    res.json({ success: true, message: 'Product deactivated successfully' });
  } catch (err) {
    next(err);
  }
};
