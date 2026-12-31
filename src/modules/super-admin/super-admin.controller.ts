import { NextFunction, Request, Response } from 'express';
import { PlatformRole } from '@prisma/client';
import {
  createStudioLeadSchema,
  createStudioProjectSchema,
  createTeamMemberSchema,
  createTenantSchema,
  recordPaymentSchema,
  renewSubscriptionSchema,
  resetPasswordSchema,
  updateCommunitySettingsSchema,
  updateStudioLeadSchema,
  updateStudioProjectSchema,
  updateSubscriptionStatusSchema,
  updateTeamMemberSchema,
  updateTenantSchema,
} from './super-admin.schema';
import {
  convertLeadToProject,
  createStudioLead,
  createStudioProject,
  createTeamMember,
  getSuperAdminOverview,
  provisionTenant,
  recordSaasPayment,
  renewTenantSubscription,
  resetTeamMemberPassword,
  resetTenantOwnerPassword,
  updateCommunityRegistrationMode,
  updateStudioLead,
  updateStudioProject,
  updateTeamMember,
  updateTenantDetails,
  updateTenantSubscriptionStatus,
} from './super-admin.service';

export async function handleOverview(req: Request, res: Response, next: NextFunction) {
  try {
    const fullData = (await getSuperAdminOverview()) as {
      kpis: {
        studioProjectsCount: number;
        openLeadsCount: number;
        [key: string]: number;
      };
      studioLeads: unknown[];
      studioProjects: unknown[];
      [key: string]: unknown;
    };

    // Strictly scope response for non-SUPER_ADMIN Studio roles (never expose tenants, payments, team, or audit logs)
    if (req.user!.platformRole !== PlatformRole.SUPER_ADMIN) {
      res.json({
        success: true,
        data: {
          kpis: {
            totalTenants: 0,
            activeTenants: 0,
            suspendedTenants: 0,
            expiringSoonCount: 0,
            monthlyMrrUsd: 0,
            collectedThisMonthUsd: 0,
            studioProjectsCount: fullData.kpis.studioProjectsCount,
            openLeadsCount: fullData.kpis.openLeadsCount,
            totalUsers: 0,
          },
          expiringSoon: [],
          tenants: [],
          payments: [],
          studioLeads: fullData.studioLeads,
          studioProjects: fullData.studioProjects,
          teamMembers: [],
          auditLogs: [],
          communityRegistrationMode: 'WAITLIST',
        },
      });
      return;
    }

    res.json({ success: true, data: fullData });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateTenant(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createTenantSchema.parse(req.body);
    const data = await provisionTenant(req.user!.userId, parsed);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateTenant(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = updateTenantSchema.parse(req.body);
    const data = await updateTenantDetails(req.user!.userId, String(req.params.tenantId), parsed);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateTenantStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { status } = updateSubscriptionStatusSchema.parse(req.body);
    const data = await updateTenantSubscriptionStatus(
      req.user!.userId,
      String(req.params.tenantId),
      status
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleRenewTenant(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = renewSubscriptionSchema.parse(req.body);
    const data = await renewTenantSubscription(
      req.user!.userId,
      String(req.params.tenantId),
      parsed
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleResetTenantPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { newPassword } = resetPasswordSchema.parse(req.body);
    const data = await resetTenantOwnerPassword(
      req.user!.userId,
      String(req.params.tenantId),
      newPassword
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleRecordPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = recordPaymentSchema.parse(req.body);
    const data = await recordSaasPayment(req.user!.userId, parsed);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateLead(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createStudioLeadSchema.parse(req.body);
    const data = await createStudioLead(req.user!.userId, parsed);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateLead(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = updateStudioLeadSchema.parse(req.body);
    const data = await updateStudioLead(req.user!.userId, String(req.params.leadId), parsed);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleConvertLead(req: Request, res: Response, next: NextFunction) {
  try {
    const budgetUsd = Number(req.body?.budgetUsd ?? 0);
    const data = await convertLeadToProject(req.user!.userId, String(req.params.leadId), budgetUsd);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateProject(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createStudioProjectSchema.parse(req.body);
    const data = await createStudioProject(req.user!.userId, parsed);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateProject(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = updateStudioProjectSchema.parse(req.body);
    const data = await updateStudioProject(req.user!.userId, String(req.params.projectId), parsed);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateTeamMember(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createTeamMemberSchema.parse(req.body);
    const data = await createTeamMember(req.user!.userId, parsed);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateTeamMember(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = updateTeamMemberSchema.parse(req.body);
    const data = await updateTeamMember(req.user!.userId, String(req.params.userId), parsed);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleResetTeamPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { newPassword } = resetPasswordSchema.parse(req.body);
    const data = await resetTeamMemberPassword(
      req.user!.userId,
      String(req.params.userId),
      newPassword
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateCommunitySettings(req: Request, res: Response, next: NextFunction) {
  try {
    const { registrationMode } = updateCommunitySettingsSchema.parse(req.body);
    const data = await updateCommunityRegistrationMode(req.user!.userId, registrationMode);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
