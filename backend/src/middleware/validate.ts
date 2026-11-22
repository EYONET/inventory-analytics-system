import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

/**
 * Reusable Zod validation middleware.
 * Validates req.body against a Zod schema and attaches the parsed
 * result to req.body (strips unknown fields automatically).
 *
 * Usage in routes:
 *   router.post('/products', authenticate, validate(createProductSchema), createProduct);
 */
export const validate =
  (schema: ZodSchema) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errors = (result.error as ZodError).errors.map((e) => ({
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

    req.body = result.data;
    next();
  };

/**
 * Validate query parameters against a Zod schema.
 * Attaches parsed params back to req.query.
 */
export const validateQuery =
  (schema: ZodSchema) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      const errors = (result.error as ZodError).errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      }));

      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: errors[0]?.message || 'Invalid query parameters',
          details: errors,
        },
      });
      return;
    }

    // Cast is necessary — Express types req.query as ParsedQs
    req.query = result.data as any;
    next();
  };

