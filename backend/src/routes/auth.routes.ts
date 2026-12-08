import { Router } from 'express';
import {
  login,
  me,
  registerStore,
  changePassword,
  refreshSession,
  logout,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { authRateLimiter, registrationRateLimiter } from '../middleware/rateLimiter';
import {
  loginSchema,
  registerStoreSchema,
  changePasswordSchema,
  refreshTokenSchema,
  logoutSchema,
} from '../schemas';

const router = Router();

// POST /api/auth/login — rate limited (10/15m IP) + account lockout (5 attempts)
router.post('/login', authRateLimiter, validate(loginSchema), login);

// POST /api/auth/register-store — rate limited to 5 per hour per IP
router.post('/register-store', registrationRateLimiter, validate(registerStoreSchema), registerStore);

// POST /api/auth/refresh — exchange valid refresh token for rotated token pair
router.post('/refresh', validate(refreshTokenSchema), refreshSession);

// POST /api/auth/logout — revoke access + refresh tokens
router.post('/logout', validate(logoutSchema), logout);

// GET /api/auth/me — returns current user profile from JWT
router.get('/me', authenticate, me);

// POST /api/auth/change-password — authenticated users only
router.post('/change-password', authenticate, validate(changePasswordSchema), changePassword);

export default router;
