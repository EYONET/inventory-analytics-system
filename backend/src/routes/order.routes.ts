import { Router } from 'express';
import {
  checkout,
  getOrders,
  getOrderReceipt,
  voidOrder,
} from '../controllers/order.controller';
import { authenticate, requireTenant, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { checkoutSchema, voidOrderSchema } from '../schemas';

const router = Router();

router.use(authenticate, requireTenant);

// POST /api/orders/checkout       — atomic POS checkout (all authenticated store users)
// GET  /api/orders                — paginated orders with date/cashier/payment/status filters
// GET  /api/orders/:id/receipt    — fetch single order receipt
// POST /api/orders/:id/void       — void/cancel order and return inventory (STORE_ADMIN+ only)
router.post('/checkout', validate(checkoutSchema), checkout);
router.get('/', getOrders);
router.get('/:id/receipt', getOrderReceipt);
router.post(
  '/:id/void',
  requireRole(['STORE_ADMIN', 'SUPER_ADMIN']),
  validate(voidOrderSchema),
  voidOrder,
);

export default router;
