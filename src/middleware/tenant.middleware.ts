import { NextFunction, Request, Response } from 'express';
import { PlatformRole, SubscriptionStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { cache } from '../lib/cache';

/**
 * Multi-tenant + Subscription Guard for /api/v1/erp/* routes.
 * Ensures every ERP request is scoped to a valid active tenant subscription.
 */
export async function requireActiveTenant(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    // Super Admin can inspect any tenant by passing ?tenantId=...
    const requestedTenantId =
      req.user.platformRole === PlatformRole.SUPER_ADMIN
        ? ((req.query.tenantId as string | undefined) || req.user.tenantId)
        : req.user.tenantId;

    if (!requestedTenantId) {
      res.status(403).json({
        success: false,
        message: 'No Business OS tenant workspace assigned to this account',
      });
      return;
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: requestedTenantId },
      include: { subscription: true },
    });

    if (!tenant || !tenant.isActive) {
      res.status(403).json({
        success: false,
        code: 'TENANT_INACTIVE',
        message: 'This Business OS workspace is inactive',
      });
      return;
    }

    const subStatus = tenant.subscription?.status;
    const isSubscriptionValid =
      subStatus === SubscriptionStatus.ACTIVE || subStatus === SubscriptionStatus.TRIAL;

    if (!isSubscriptionValid && req.user.platformRole !== PlatformRole.SUPER_ADMIN) {
      res.status(402).json({
        success: false,
        code: 'SUBSCRIPTION_SUSPENDED',
        message: 'Your Business OS subscription is suspended or expired. Please contact Codex Universe.',
      });
      return;
    }

    // Log Super Admin support access into a client's ERP workspace (throttled once per 5 min)
    if (req.user.platformRole === PlatformRole.SUPER_ADMIN) {
      const logKey = `sec:sa-erp:${req.user.userId}:${tenant.id}`;
      const alreadyLogged = await cache.get<boolean>(logKey);
      if (!alreadyLogged) {
        await cache.set(logKey, true, 300);
        void prisma.auditLog.create({
          data: {
            actorId: req.user.userId,
            tenantId: tenant.id,
            action: 'SUPER_ADMIN_TENANT_ACCESS',
            metadata: { tenantName: tenant.name },
          },
        });
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}
