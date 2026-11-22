import { Router } from 'express';
import { getStaff, createStaff, updateStaff, toggleStaffActive } from '../controllers/staff.controller';
import { authenticate, requireTenant, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createStaffSchema, updateStaffSchema } from '../schemas';

const router = Router();

// All staff routes: authenticated STORE_ADMIN or SUPER_ADMIN only
router.use(authenticate, requireTenant, requireRole(['STORE_ADMIN', 'SUPER_ADMIN']));

router.get('/', getStaff);
router.post('/', validate(createStaffSchema), createStaff);
router.put('/:id', validate(updateStaffSchema), updateStaff);
router.patch('/:id/toggle', toggleStaffActive);

export default router;
