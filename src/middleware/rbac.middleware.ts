import { NextFunction, Request, Response } from 'express';
import { PlatformRole } from '@prisma/client';

/**
 * Platform-level RBAC guard.
 * SUPER_ADMIN always passes platform checks for parental governance across all 3 dashboards.
 */
export function requirePlatformRoles(...allowedRoles: PlatformRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    if (
      req.user.platformRole === PlatformRole.SUPER_ADMIN ||
      allowedRoles.includes(req.user.platformRole)
    ) {
      next();
      return;
    }

    res.status(403).json({
      success: false,
      message: 'Forbidden: Your role does not have access to this resource',
    });
  };
}
