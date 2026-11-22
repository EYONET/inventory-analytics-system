import { Router } from 'express';
import { login, me, registerStore, changePassword } from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { authRateLimiter, registrationRateLimiter } from '../middleware/rateLimiter';
import { loginSchema, registerStoreSchema, changePasswordSchema } from '../schemas';

const router = Router();

// POST /api/auth/login — rate limited to 10 attempts per 15 min per IP
router.post('/login', authRateLimiter, validate(loginSchema), login);

// POST /api/auth/register-store — rate limited to 5 per hour per IP
router.post('/register-store', registrationRateLimiter, validate(registerStoreSchema), registerStore);

// GET /api/auth/me — returns current user profile from JWT
router.get('/me', authenticate, me);

// POST /api/auth/change-password — authenticated users only
router.post('/change-password', authenticate, validate(changePasswordSchema), changePassword);

export default router;
