import { PlatformRole, SubscriptionStatus, TenantRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { hashPassword } from '../../lib/password';
import { z } from 'zod';
import { createTenantSchema } from './super-admin.schema';

const ALL_ERP_MODULES = [
  'dashboard', 'products', 'inventory', 'orders', 'customers',
  'suppliers', 'production', 'courier', 'cod', 'returns',
  'finance', 'marketing', 'reports', 'employees',
];

export async function getSuperAdminOverview() {
  const [tenants, studioProjects, totalUsers] = await Promise.all([
    prisma.tenant.findMany({
      include: {
        subscription: true,
        memberships: {
          where: { role: TenantRole.TENANT_ADMIN },
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.studioProject.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.user.count(),
  ]);

  const activeTenants = tenants.filter(
    (t) =>
      t.subscription?.status === SubscriptionStatus.ACTIVE ||
      t.subscription?.status === SubscriptionStatus.TRIAL
  );

  const monthlyMrrUsd = activeTenants.reduce(
    (sum, t) => sum + (t.subscription?.monthlyPriceUsd ?? 0),
    0
  );

  return {
    kpis: {
      totalTenants: tenants.length,
      activeTenants: activeTenants.length,
      monthlyMrrUsd,
      studioProjectsCount: studioProjects.length,
      totalUsers,
    },
    tenants,
    studioProjects,
  };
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

  const result = await prisma.$transaction(async (tx) => {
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
        contactEmail: owner.email,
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
            allowedModules: ALL_ERP_MODULES,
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
        metadata: { brandName: tenant.name, ownerEmail: owner.email, plan: input.plan },
      },
    });

    return tenant;
  });

  return result;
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
