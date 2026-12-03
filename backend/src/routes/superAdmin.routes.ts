import { Router } from 'express';
import {
  getPlatformStats,
  getPlatformRevenueTrends,
  getAllTenants,
  getTenantDetails,
  activateTenant,
  toggleTenantStatus,
} from '../controllers/superAdmin.controller';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { activateTenantSchema, toggleTenantStatusSchema } from '../schemas';

const router = Router();

// Strictly reserved for platform SUPER_ADMIN
router.use(authenticate, requireRole(['SUPER_ADMIN']));

router.get('/stats', getPlatformStats);
router.get('/revenue-trends', getPlatformRevenueTrends);
router.get('/tenants', getAllTenants);
router.get('/tenants/:id', getTenantDetails);
router.post('/tenants/:id/activate', validate(activateTenantSchema), activateTenant);
router.post('/tenants/:id/toggle-status', validate(toggleTenantStatusSchema), toggleTenantStatus);

export default router;
