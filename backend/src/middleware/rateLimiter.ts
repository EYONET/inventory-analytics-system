import rateLimit from 'express-rate-limit';

/**
 * Strict limiter for authentication endpoints.
 * Allows 10 attempts per 15-minute window per IP.
 * Protects against credential stuffing & brute-force attacks.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many login attempts. Please wait 15 minutes before trying again.',
    },
  },
  skipSuccessfulRequests: true, // Only count failed attempts
});

/**
 * General API limiter.
 * 300 requests per minute per IP — generous for a POS environment
 * but still protects against abuse.
 */
export const generalRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please slow down.',
    },
  },
});

/**
 * Strict limiter for store registration.
 * 5 registrations per hour per IP — prevents mass fake account creation.
 */
export const registrationRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many registration attempts from this IP. Please try again later.',
    },
  },
});

