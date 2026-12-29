import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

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
  const message =
    err instanceof Error ? err.message : 'Internal server error';

  res.status(status).json({
    success: false,
    message,
  });
}
