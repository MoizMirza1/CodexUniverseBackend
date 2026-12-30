import { Router } from 'express';
import { PlatformRole } from '@prisma/client';
import { requireAuth } from '../../middleware/auth.middleware';
import { requirePlatformRoles } from '../../middleware/rbac.middleware';
import {
  handleConvertLead,
  handleCreateLead,
  handleCreateProject,
  handleCreateTeamMember,
  handleCreateTenant,
  handleOverview,
  handleRecordPayment,
  handleRenewTenant,
  handleResetTeamPassword,
  handleResetTenantPassword,
  handleUpdateCommunitySettings,
  handleUpdateLead,
  handleUpdateProject,
  handleUpdateTeamMember,
  handleUpdateTenant,
  handleUpdateTenantStatus,
} from './super-admin.controller';

const router = Router();

router.use(requireAuth);

// Overview (readable by SUPER_ADMIN and STUDIO team)
router.get(
  '/overview',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN, PlatformRole.STUDIO_ADMIN, PlatformRole.STUDIO_MEMBER),
  handleOverview
);

// Business OS Tenants & Subscriptions (STRICTLY SUPER_ADMIN)
router.post('/tenants', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleCreateTenant);
router.patch('/tenants/:tenantId', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleUpdateTenant);
router.patch('/tenants/:tenantId/status', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleUpdateTenantStatus);
router.post('/tenants/:tenantId/renew', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleRenewTenant);
router.post('/tenants/:tenantId/reset-password', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleResetTenantPassword);

// Payments Ledger (STRICTLY SUPER_ADMIN)
router.post('/payments', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleRecordPayment);

// Codex Studio Leads & Projects (SUPER_ADMIN + STUDIO_ADMIN + STUDIO_MEMBER)
router.post(
  '/studio/leads',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN, PlatformRole.STUDIO_ADMIN, PlatformRole.STUDIO_MEMBER),
  handleCreateLead
);
router.patch(
  '/studio/leads/:leadId',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN, PlatformRole.STUDIO_ADMIN, PlatformRole.STUDIO_MEMBER),
  handleUpdateLead
);
router.post(
  '/studio/leads/:leadId/convert',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN, PlatformRole.STUDIO_ADMIN),
  handleConvertLead
);
router.post(
  '/studio/projects',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN, PlatformRole.STUDIO_ADMIN),
  handleCreateProject
);
router.patch(
  '/studio/projects/:projectId',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN, PlatformRole.STUDIO_ADMIN),
  handleUpdateProject
);

// Team & Platform RBAC (STRICTLY SUPER_ADMIN)
router.post('/team', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleCreateTeamMember);
router.patch('/team/:userId', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleUpdateTeamMember);
router.post('/team/:userId/reset-password', requirePlatformRoles(PlatformRole.SUPER_ADMIN), handleResetTeamPassword);

// Community Governance (STRICTLY SUPER_ADMIN)
router.patch(
  '/community/settings',
  requirePlatformRoles(PlatformRole.SUPER_ADMIN),
  handleUpdateCommunitySettings
);

export default router;
