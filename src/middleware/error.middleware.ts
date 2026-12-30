import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: err.flatten().fieldErrors,
    });
    return;
  }

  console.error('[API Error]', err);
  const status = (err as { status?: number })?.status ?? 500;

  // In production, never leak internal 500 / database stack messages to clients
  const message =
    status >= 500 && env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err instanceof Error
      ? err.message
      : 'Internal server error';

  res.status(status).json({
    success: false,
    message,
  });
}
