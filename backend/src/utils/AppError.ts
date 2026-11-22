/**
 * Typed application error.
 * Throw this anywhere in controllers/services; the global error handler
 * will convert it into a consistent JSON response.
 *
 * Usage:
 *   throw new AppError('Product not found', 404, 'NOT_FOUND');
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'INTERNAL_ERROR',
    isOperational: boolean = true,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, AppError.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

/** Convenience factory helpers */
export const NotFoundError = (resource: string) =>
  new AppError(`${resource} not found`, 404, 'NOT_FOUND');

export const ForbiddenError = (msg = 'Access denied') =>
  new AppError(msg, 403, 'FORBIDDEN');

export const UnauthorizedError = (msg = 'Authentication required') =>
  new AppError(msg, 401, 'UNAUTHORIZED');

export const ValidationError = (msg: string) =>
  new AppError(msg, 400, 'VALIDATION_ERROR');

export const ConflictError = (msg: string) =>
  new AppError(msg, 409, 'CONFLICT');

