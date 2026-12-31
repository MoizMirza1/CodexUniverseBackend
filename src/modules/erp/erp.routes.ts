import { Router } from 'express';
import { PlatformRole } from '@prisma/client';
import { requireAuth } from '../../middleware/auth.middleware';
import { requirePlatformRoles } from '../../middleware/rbac.middleware';
import { requireActiveTenant, requireTenantModule } from '../../middleware/tenant.middleware';
import { prisma } from '../../lib/prisma';

const router = Router();

router.use(requireAuth);
router.use(requirePlatformRoles(PlatformRole.TENANT_USER));
router.use(requireActiveTenant);

router.get('/overview', requireTenantModule('dashboard'), async (req, res, next) => {
  try {
    const tenantId =
      req.user!.platformRole === PlatformRole.SUPER_ADMIN
        ? ((req.query.tenantId as string | undefined) || req.user!.tenantId!)
        : req.user!.tenantId!;

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { subscription: true },
    });

    res.json({
      success: true,
      data: {
        tenant,
        kpis: {
          monthlyOrders: 0,
          grossRevenueUsd: 0,
          pendingCodUsd: 0,
          lowStockVariants: 0,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
