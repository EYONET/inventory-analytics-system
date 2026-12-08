import { Router } from 'express';
import {
  getProducts,
  getProductByBarcode,
  createProduct,
  updateProduct,
  renameCategory,
  adjustStock,
  bulkImportProducts,
  deleteProduct,
} from '../controllers/product.controller';
import { authenticate, requireTenant, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createProductSchema,
  updateProductSchema,
  adjustStockSchema,
  bulkImportSchema,
  renameCategorySchema,
} from '../schemas';

const router = Router();

// All product routes require valid auth + store tenant context
router.use(authenticate, requireTenant);

// GET  /api/products             — supports optional cursor, limit, category, search, stockStatus
// GET  /api/products/barcode/:b  — fast barcode/SKU lookup
router.get('/', getProducts);
router.get('/barcode/:barcode', getProductByBarcode);

// STORE_ADMIN or SUPER_ADMIN endpoints:
router.post(
  '/',
  requireRole(['STORE_ADMIN', 'SUPER_ADMIN']),
  validate(createProductSchema),
  createProduct,
);
router.post(
  '/bulk-import',
  requireRole(['STORE_ADMIN', 'SUPER_ADMIN']),
  validate(bulkImportSchema),
  bulkImportProducts,
);
router.post(
  '/categories/rename',
  requireRole(['STORE_ADMIN', 'SUPER_ADMIN']),
  validate(renameCategorySchema),
  renameCategory,
);
router.put(
  '/:id',
  requireRole(['STORE_ADMIN', 'SUPER_ADMIN']),
  validate(updateProductSchema),
  updateProduct,
);
router.patch(
  '/:id',
  requireRole(['STORE_ADMIN', 'SUPER_ADMIN']),
  validate(updateProductSchema),
  updateProduct,
);
router.post(
  '/:id/adjust-stock',
  requireRole(['STORE_ADMIN', 'SUPER_ADMIN']),
  validate(adjustStockSchema),
  adjustStock,
);
router.delete('/:id', requireRole(['STORE_ADMIN', 'SUPER_ADMIN']), deleteProduct);

export default router;
