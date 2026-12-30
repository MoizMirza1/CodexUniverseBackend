import { LeadStatus, PlatformRole, SubscriptionStatus, TenantRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { hashPassword } from '../../lib/password';
import { cache } from '../../lib/cache';
import { revokeUserSessions } from '../../lib/security';
import {
  createStudioLeadSchema,
  createStudioProjectSchema,
  createTeamMemberSchema,
  createTenantSchema,
  recordPaymentSchema,
  renewSubscriptionSchema,
  updateStudioLeadSchema,
  updateStudioProjectSchema,
  updateTeamMemberSchema,
  updateTenantSchema,
} from './super-admin.schema';

const ALL_ERP_MODULES = [
  'dashboard', 'products', 'inventory', 'orders', 'customers',
  'suppliers', 'production', 'courier', 'cod', 'returns',
  'finance', 'marketing', 'reports', 'employees',
];

const SUPER_ADMIN_CACHE_KEY = 'super-admin:overview';

export async function getSuperAdminOverview() {
  const cached = await cache.get<Record<string, unknown>>(SUPER_ADMIN_CACHE_KEY);
  if (cached) return cached;

  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    tenants,
    payments,
    studioLeads,
    studioProjects,
    teamMembers,
    auditLogs,
    totalUsers,
    communitySetting,
  ] = await Promise.all([
    prisma.tenant.findMany({
      include: {
        subscription: true,
        memberships: {
          where: { role: TenantRole.TENANT_ADMIN },
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
        _count: { select: { memberships: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.payment.findMany({
      include: {
        tenant: { select: { id: true, name: true } },
        recordedBy: { select: { fullName: true } },
      },
      orderBy: { paidAt: 'desc' },
      take: 50,
    }),
    prisma.studioLead.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.studioProject.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.user.findMany({
      where: {
        platformRole: {
          in: [
            PlatformRole.SUPER_ADMIN,
            PlatformRole.STUDIO_ADMIN,
            PlatformRole.STUDIO_MEMBER,
            PlatformRole.COMMUNITY_ADMIN,
          ],
        },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        platformRole: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.auditLog.findMany({
      include: {
        actor: { select: { fullName: true, email: true } },
        tenant: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.user.count(),
    prisma.platformSetting.findUnique({ where: { key: 'community_registration_mode' } }),
  ]);

  const activeTenants = tenants.filter(
    (t) =>
      t.subscription?.status === SubscriptionStatus.ACTIVE ||
      t.subscription?.status === SubscriptionStatus.TRIAL
  );

  const expiringSoon = tenants.filter(
    (t) =>
      t.subscription &&
      t.subscription.status !== SubscriptionStatus.CANCELLED &&
      t.subscription.endsAt <= in7Days
  );

  const monthlyMrrUsd = activeTenants.reduce(
    (sum, t) => sum + (t.subscription?.monthlyPriceUsd ?? 0),
    0
  );

  const collectedThisMonthUsd = payments
    .filter((p) => p.paidAt >= startOfMonth)
    .reduce((sum, p) => sum + p.amountUsd, 0);

  const result = {
    kpis: {
      totalTenants: tenants.length,
      activeTenants: activeTenants.length,
      suspendedTenants: tenants.length - activeTenants.length,
      expiringSoonCount: expiringSoon.length,
      monthlyMrrUsd,
      collectedThisMonthUsd,
      studioProjectsCount: studioProjects.length,
      openLeadsCount: studioLeads.filter(
        (l) => l.status !== LeadStatus.WON && l.status !== LeadStatus.LOST
      ).length,
      totalUsers,
    },
    expiringSoon,
    tenants,
    payments,
    studioLeads,
    studioProjects,
    teamMembers,
    auditLogs,
    communityRegistrationMode: communitySetting?.value ?? 'WAITLIST',
  };

  await cache.set(SUPER_ADMIN_CACHE_KEY, result, 20);
  return result;
}

export async function provisionTenant(
  actorId: string,
  input: z.infer<typeof createTenantSchema>
) {
  const slug =
    input.brandName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Math.floor(100 + Math.random() * 900);

  const passwordHash = await hashPassword(input.ownerPassword);
  const modules = input.enabledModules?.length ? input.enabledModules : ALL_ERP_MODULES;

  return prisma.$transaction(async (tx) => {
    const owner = await tx.user.create({
      data: {
        email: input.ownerEmail.toLowerCase().trim(),
        fullName: input.ownerName,
        passwordHash,
        platformRole: PlatformRole.TENANT_USER,
      },
    });

    const tenant = await tx.tenant.create({
      data: {
        name: input.brandName,
        slug,
        industry: input.industry,
        contactEmail: owner.email,
        maxStaff: input.maxStaff,
        enabledModules: modules,
        subscription: {
          create: {
            plan: input.plan,
            status: SubscriptionStatus.ACTIVE,
            monthlyPriceUsd: input.monthlyPriceUsd,
            endsAt: new Date(Date.now() + input.durationDays * 24 * 60 * 60 * 1000),
          },
        },
        memberships: {
          create: {
            userId: owner.id,
            role: TenantRole.TENANT_ADMIN,
            allowedModules: modules,
          },
        },
      },
      include: { subscription: true },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        tenantId: tenant.id,
        action: 'TENANT_PROVISIONED',
        metadata: {
          brandName: tenant.name,
          ownerEmail: owner.email,
          plan: input.plan,
          maxStaff: input.maxStaff,
        },
      },
    });

    return tenant;
  });
}

export async function updateTenantDetails(
  actorId: string,
  tenantId: string,
  input: z.infer<typeof updateTenantSchema>
) {
  const updated = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.update({
      where: { id: tenantId },
      data: {
        ...(input.name ? { name: input.name } : {}),
        ...(input.maxStaff !== undefined ? { maxStaff: input.maxStaff } : {}),
        ...(input.enabledModules ? { enabledModules: input.enabledModules } : {}),
      },
    });

    if (input.plan || input.monthlyPriceUsd !== undefined) {
      await tx.subscription.update({
        where: { tenantId },
        data: {
          ...(input.plan ? { plan: input.plan } : {}),
          ...(input.monthlyPriceUsd !== undefined ? { monthlyPriceUsd: input.monthlyPriceUsd } : {}),
        },
      });
    }

    if (input.enabledModules) {
      await tx.tenantMembership.updateMany({
        where: { tenantId, role: TenantRole.TENANT_ADMIN },
        data: { allowedModules: input.enabledModules },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId,
        tenantId,
        action: 'TENANT_UPDATED',
        metadata: input,
      },
    });

    return tenant;
  });

  return updated;
}

export async function updateTenantSubscriptionStatus(
  actorId: string,
  tenantId: string,
  status: SubscriptionStatus
) {
  const updated = await prisma.subscription.update({
    where: { tenantId },
    data: { status },
  });

  await prisma.auditLog.create({
    data: {
      actorId,
      tenantId,
      action: 'TENANT_SUBSCRIPTION_STATUS_UPDATED',
      metadata: { status },
    },
  });

  return updated;
}

export async function renewTenantSubscription(
  actorId: string,
  tenantId: string,
  input: z.infer<typeof renewSubscriptionSchema>
) {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.findUnique({ where: { tenantId } });
    if (!sub) {
      const err = new Error('Subscription not found') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    const baseDate = sub.endsAt > new Date() ? sub.endsAt : new Date();
    const newEndsAt = new Date(baseDate.getTime() + input.extendDays * 24 * 60 * 60 * 1000);

    const updatedSub = await tx.subscription.update({
      where: { tenantId },
      data: {
        status: SubscriptionStatus.ACTIVE,
        endsAt: newEndsAt,
      },
    });

    if (input.recordPayment) {
      await tx.payment.create({
        data: {
          tenantId,
          recordedById: actorId,
          amountUsd: input.amountUsd ?? sub.monthlyPriceUsd,
          method: input.method,
          referenceNo: input.referenceNo || null,
          notes: input.notes || `Subscription renewed (+${input.extendDays} days)`,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId,
        tenantId,
        action: 'SUBSCRIPTION_RENEWED',
        metadata: { extendDays: input.extendDays, newEndsAt: newEndsAt.toISOString() },
      },
    });

    return updatedSub;
  });
}

export async function resetTenantOwnerPassword(
  actorId: string,
  tenantId: string,
  newPassword: string
) {
  const ownerMembership = await prisma.tenantMembership.findFirst({
    where: { tenantId, role: TenantRole.TENANT_ADMIN },
  });

  if (!ownerMembership) {
    const err = new Error('Tenant owner not found') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: ownerMembership.userId },
    data: { passwordHash },
  });
  await revokeUserSessions(ownerMembership.userId);

  await prisma.auditLog.create({
    data: {
      actorId,
      tenantId,
      action: 'TENANT_OWNER_PASSWORD_RESET',
      metadata: { targetUserId: ownerMembership.userId },
    },
  });

  return { reset: true };
}

export async function recordSaasPayment(
  actorId: string,
  input: z.infer<typeof recordPaymentSchema>
) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        tenantId: input.tenantId,
        recordedById: actorId,
        amountUsd: input.amountUsd,
        method: input.method,
        referenceNo: input.referenceNo || null,
        notes: input.notes || null,
      },
      include: { tenant: { select: { name: true } } },
    });

    if (input.autoExtendDays > 0) {
      const sub = await tx.subscription.findUnique({ where: { tenantId: input.tenantId } });
      if (sub) {
        const baseDate = sub.endsAt > new Date() ? sub.endsAt : new Date();
        await tx.subscription.update({
          where: { tenantId: input.tenantId },
          data: {
            status: SubscriptionStatus.ACTIVE,
            endsAt: new Date(baseDate.getTime() + input.autoExtendDays * 24 * 60 * 60 * 1000),
          },
        });
      }
    }

    await tx.auditLog.create({
      data: {
        actorId,
        tenantId: input.tenantId,
        action: 'PAYMENT_RECORDED',
        metadata: { amountUsd: input.amountUsd, method: input.method, autoExtendDays: input.autoExtendDays },
      },
    });

    return payment;
  });
}

export async function createStudioLead(
  actorId: string,
  input: z.infer<typeof createStudioLeadSchema>
) {
  const lead = await prisma.studioLead.create({ data: input });
  await prisma.auditLog.create({
    data: { actorId, action: 'STUDIO_LEAD_CREATED', metadata: { businessName: lead.businessName } },
  });
  return lead;
}

export async function updateStudioLead(
  actorId: string,
  leadId: string,
  input: z.infer<typeof updateStudioLeadSchema>
) {
  const lead = await prisma.studioLead.update({ where: { id: leadId }, data: input });
  await prisma.auditLog.create({
    data: { actorId, action: 'STUDIO_LEAD_UPDATED', metadata: { leadId, status: lead.status } },
  });
  return lead;
}

export async function convertLeadToProject(
  actorId: string,
  leadId: string,
  budgetUsd = 0
) {
  return prisma.$transaction(async (tx) => {
    const lead = await tx.studioLead.findUnique({ where: { id: leadId } });
    if (!lead) {
      const err = new Error('Lead not found') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    await tx.studioLead.update({
      where: { id: leadId },
      data: { status: LeadStatus.WON },
    });

    const project = await tx.studioProject.create({
      data: {
        clientName: lead.businessName,
        projectTitle: `${lead.businessName} — Digital Project`,
        source: lead.source,
        assignedTo: lead.assignedTo,
        status: 'PLANNING',
        budgetUsd,
        paidUsd: 0,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'STUDIO_LEAD_CONVERTED',
        metadata: { leadId, projectId: project.id, clientName: project.clientName },
      },
    });

    return project;
  });
}

export async function createStudioProject(
  actorId: string,
  input: z.infer<typeof createStudioProjectSchema>
) {
  const project = await prisma.studioProject.create({ data: input });
  await prisma.auditLog.create({
    data: { actorId, action: 'STUDIO_PROJECT_CREATED', metadata: { clientName: project.clientName } },
  });
  return project;
}

export async function updateStudioProject(
  actorId: string,
  projectId: string,
  input: z.infer<typeof updateStudioProjectSchema>
) {
  const project = await prisma.studioProject.update({ where: { id: projectId }, data: input });
  await prisma.auditLog.create({
    data: { actorId, action: 'STUDIO_PROJECT_UPDATED', metadata: { projectId, status: project.status } },
  });
  return project;
}

export async function createTeamMember(
  actorId: string,
  input: z.infer<typeof createTeamMemberSchema>
) {
  const passwordHash = await hashPassword(input.password);
  const member = await prisma.user.create({
    data: {
      fullName: input.fullName,
      email: input.email.toLowerCase().trim(),
      passwordHash,
      platformRole: input.platformRole,
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      platformRole: true,
      isActive: true,
      createdAt: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId,
      action: 'TEAM_MEMBER_ADDED',
      metadata: { email: member.email, role: member.platformRole },
    },
  });

  return member;
}

export async function updateTeamMember(
  actorId: string,
  targetUserId: string,
  input: z.infer<typeof updateTeamMemberSchema>
) {
  if (actorId === targetUserId && input.isActive === false) {
    const err = new Error('You cannot deactivate your own Super Admin account') as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: input,
    select: { id: true, fullName: true, email: true, platformRole: true, isActive: true },
  });

  if (input.isActive === false || input.platformRole) {
    await revokeUserSessions(targetUserId);
  }

  await prisma.auditLog.create({
    data: {
      actorId,
      action: 'TEAM_MEMBER_UPDATED',
      metadata: { targetUserId, ...input },
    },
  });

  return updated;
}

export async function resetTeamMemberPassword(
  actorId: string,
  targetUserId: string,
  newPassword: string
) {
  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({ where: { id: targetUserId }, data: { passwordHash } });
  await revokeUserSessions(targetUserId);

  await prisma.auditLog.create({
    data: {
      actorId,
      action: 'TEAM_PASSWORD_RESET',
      metadata: { targetUserId },
    },
  });

  return { reset: true };
}

export async function updateCommunityRegistrationMode(
  actorId: string,
  registrationMode: string
) {
  const setting = await prisma.platformSetting.upsert({
    where: { key: 'community_registration_mode' },
    update: { value: registrationMode },
    create: { key: 'community_registration_mode', value: registrationMode },
  });

  await prisma.auditLog.create({
    data: {
      actorId,
      action: 'COMMUNITY_SETTINGS_UPDATED',
      metadata: { registrationMode },
    },
  });

  return setting;
}
