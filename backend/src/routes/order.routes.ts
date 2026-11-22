import { Router } from 'express';
import { checkout, getOrders, getOrderReceipt } from '../controllers/order.controller';
import { authenticate, requireTenant } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { checkoutSchema } from '../schemas';

const router = Router();

router.use(authenticate, requireTenant);

// POST /api/orders/checkout  — atomic POS checkout (all roles in a store can checkout)
// GET  /api/orders            — paginated order history
// GET  /api/orders/:id/receipt — single receipt by order ID
router.post('/checkout', validate(checkoutSchema), checkout);
router.get('/', getOrders);
router.get('/:id/receipt', getOrderReceipt);

export default router;
