import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { AppError } from '../utils/AppError';

/**
 * Centralized Express error handler.
 * Place LAST in server.ts (after all routes).
 *
 * Handles:
 *  - AppError     → operational errors (validation, not-found, auth)
 *  - ZodError     → schema validation failures (fallback if validate() middleware was bypassed)
 *  - Prisma errors → known DB constraint violations
 *  - Unknown errors → 500 with sanitized message
 */
export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction,
): void => {
  // 1. Operational AppError
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  // 2. Zod validation error (if bypass validate() middleware)
  if (err instanceof ZodError) {
    const errors = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: errors[0]?.message || 'Validation failed',
        details: errors,
      },
    });
    return;
  }

  // 3. Prisma known request errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        // Unique constraint violation
        const fields = (err.meta?.target as string[]) || [];
        res.status(409).json({
          success: false,
          error: {
            code: 'CONFLICT',
            message: `A record with this ${fields.join(', ')} already exists`,
          },
        });
        return;
      }
      case 'P2025': {
        // Record not found (update/delete on non-existent record)
        res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'The requested record does not exist',
          },
        });
        return;
      }
      case 'P2003': {
        // Foreign key constraint violation
        res.status(400).json({
          success: false,
          error: {
            code: 'REFERENCE_ERROR',
            message: 'Related record does not exist',
          },
        });
        return;
      }
      default: {
        console.error('[Prisma Error]', err.code, err.message);
        res.status(500).json({
          success: false,
          error: {
            code: 'DATABASE_ERROR',
            message: 'A database error occurred',
          },
        });
        return;
      }
    }
  }

  // 4. Prisma validation error (bad query shape)
  if (err instanceof Prisma.PrismaClientValidationError) {
    console.error('[Prisma Validation]', err.message);
    res.status(500).json({
      success: false,
      error: {
        code: 'DATABASE_QUERY_ERROR',
        message: 'Invalid database query',
      },
    });
    return;
  }

  // 5. Unknown / unexpected errors
  const message = err instanceof Error ? err.message : 'An unexpected error occurred';
  console.error('[Unhandled Error]', err);

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message:
        process.env.NODE_ENV === 'production'
          ? 'Internal server error'
          : message,
    },
  });
};

/**
 * 404 handler — place before errorHandler in server.ts.
 */
export const notFoundHandler = (req: Request, res: Response): void => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
};

