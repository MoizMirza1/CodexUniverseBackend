import { Router } from 'express';
import { PlatformRole } from '@prisma/client';
import { requireAuth } from '../../middleware/auth.middleware';
import { requirePlatformRoles } from '../../middleware/rbac.middleware';
import {
  handleCreateTenant,
  handleOverview,
  handleUpdateTenantStatus,
} from './super-admin.controller';

const router = Router();

router.use(requireAuth);

// Overview is readable by SUPER_ADMIN and STUDIO_ADMIN (UI filters tabs by role)
router.get(
  '/overview',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN, PlatformRole.STUDIO_ADMIN, PlatformRole.STUDIO_MEMBER),
  handleOverview
);

// Tenant provisioning & subscription governance: STRICTLY SUPER_ADMIN only
router.post('/tenants', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleCreateTenant);
router.patch(
  '/tenants/:tenantId/status',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN),
  handleUpdateTenantStatus
);

export default router;
