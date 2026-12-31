import { NextFunction, Request, Response } from 'express';
import { PlatformRole, SubscriptionStatus, TenantRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { cache } from '../lib/cache';

declare global {
  namespace Express {
    interface Request {
      tenantContext?: {
        tenantId: string;
        tenantRole: TenantRole | 'SUPER_ADMIN';
        allowedModules: string[];
        enabledModules: string[];
      };
    }
  }
}

/**
 * Multi-tenant + Subscription + Membership Guard for /api/v1/erp/* routes.
 * Enforces: active tenant, valid non-expired subscription, and loads real tenant RBAC membership.
 */
export async function requireActiveTenant(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    const isSuperAdmin = req.user.platformRole === PlatformRole.SUPER_ADMIN;
    const requestedTenantId = isSuperAdmin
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

    const sub = tenant.subscription;
    const statusValid =
      sub?.status === SubscriptionStatus.ACTIVE || sub?.status === SubscriptionStatus.TRIAL;
    const notExpired = Boolean(sub?.endsAt && sub.endsAt > new Date());

    if ((!statusValid || !notExpired) && !isSuperAdmin) {
      res.status(402).json({
        success: false,
        code: 'SUBSCRIPTION_SUSPENDED',
        message: 'Your Business OS subscription is suspended or expired. Please contact Codex Universe.',
      });
      return;
    }

    if (isSuperAdmin) {
      req.tenantContext = {
        tenantId: tenant.id,
        tenantRole: 'SUPER_ADMIN',
        allowedModules: tenant.enabledModules,
        enabledModules: tenant.enabledModules,
      };

      // Log Super Admin support access into a client's ERP workspace (throttled once per 5 min)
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
      next();
      return;
    }

    // Verify real TenantMembership from database for non-Super-Admin users
    const membership = await prisma.tenantMembership.findUnique({
      where: { userId_tenantId: { userId: req.user.userId, tenantId: tenant.id } },
    });

    if (!membership) {
      res.status(403).json({
        success: false,
        message: 'Forbidden: You are not a member of this Business OS workspace',
      });
      return;
    }

    req.tenantContext = {
      tenantId: tenant.id,
      tenantRole: membership.role,
      allowedModules: membership.allowedModules,
      enabledModules: tenant.enabledModules,
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Enforces tenant-level role permissions (e.g., TENANT_ADMIN only for staff/finance actions).
 */
export function requireTenantRoles(...allowedRoles: TenantRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ctx = req.tenantContext;
    if (!ctx) {
      res.status(403).json({ success: false, message: 'Tenant context missing' });
      return;
    }
    if (ctx.tenantRole === 'SUPER_ADMIN' || allowedRoles.includes(ctx.tenantRole)) {
      next();
      return;
    }
    res.status(403).json({
      success: false,
      message: 'Forbidden: Your workspace role does not permit this action',
    });
  };
}

/**
 * Enforces both tenant plan module availability AND staff member module RBAC on backend APIs.
 */
export function requireTenantModule(moduleId: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ctx = req.tenantContext;
    if (!ctx) {
      res.status(403).json({ success: false, message: 'Tenant context missing' });
      return;
    }
    if (ctx.tenantRole === 'SUPER_ADMIN') {
      next();
      return;
    }
    if (!ctx.enabledModules.includes(moduleId)) {
      res.status(403).json({
        success: false,
        message: `The ${moduleId} module is not enabled on your subscription plan`,
      });
      return;
    }
    if (ctx.tenantRole === TenantRole.TENANT_ADMIN || ctx.allowedModules.includes(moduleId)) {
      next();
      return;
    }
    res.status(403).json({
      success: false,
      message: `Forbidden: You do not have permission to access the ${moduleId} module`,
    });
  };
}
