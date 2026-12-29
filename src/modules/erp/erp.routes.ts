import { Router } from 'express';
import { PlatformRole } from '@prisma/client';
import { requireAuth } from '../../middleware/auth.middleware';
import { requirePlatformRoles } from '../../middleware/rbac.middleware';
import { requireActiveTenant } from '../../middleware/tenant.middleware';
import { prisma } from '../../lib/prisma';

const router = Router();

router.use(requireAuth);
router.use(requirePlatformRoles(PlatformRole.TENANT_USER));
router.use(requireActiveTenant);

router.get('/overview', async (req, res, next) => {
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
        // Phase 1 static KPIs — will be replaced by live Clothing ERP tables in Phase 2
        kpis: {
          monthlyOrders: 148,
          grossRevenueUsd: 5420,
          pendingCodUsd: 1280,
          lowStockVariants: 4,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
