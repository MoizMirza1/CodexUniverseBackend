import { PlatformRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { verifyPassword } from '../../lib/password';
import { signAccessToken } from '../../lib/jwt';
import { LoginInput } from './auth.schema';

function resolveDefaultDashboard(platformRole: PlatformRole): string {
  switch (platformRole) {
    case PlatformRole.SUPER_ADMIN:
    case PlatformRole.STUDIO_ADMIN:
    case PlatformRole.STUDIO_MEMBER:
      return '/super-admin';
    case PlatformRole.COMMUNITY_ADMIN:
    case PlatformRole.COMMUNITY_MEMBER:
      return '/community';
    case PlatformRole.TENANT_USER:
    default:
      return '/erp';
  }
}

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase().trim() },
    include: {
      tenantMemberships: {
        include: {
          tenant: {
            include: { subscription: true },
          },
        },
        take: 1,
      },
    },
  });

  if (!user || !user.isActive) {
    const err = new Error('Invalid email or password') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    const err = new Error('Invalid email or password') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const primaryMembership = user.tenantMemberships[0] ?? null;

  const token = signAccessToken({
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    platformRole: user.platformRole,
    tenantId: primaryMembership?.tenantId ?? null,
    tenantRole: primaryMembership?.role ?? null,
  });

  return {
    token,
    redirectTo: resolveDefaultDashboard(user.platformRole),
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      platformRole: user.platformRole,
      tenant: primaryMembership
        ? {
            id: primaryMembership.tenant.id,
            name: primaryMembership.tenant.name,
            slug: primaryMembership.tenant.slug,
            role: primaryMembership.role,
            allowedModules: primaryMembership.allowedModules,
            subscriptionStatus: primaryMembership.tenant.subscription?.status ?? 'SUSPENDED',
            subscriptionPlan: primaryMembership.tenant.subscription?.plan ?? 'MONTHLY',
          }
        : null,
    },
  };
}

export async function getCurrentUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      tenantMemberships: {
        include: {
          tenant: {
            include: { subscription: true },
          },
        },
        take: 1,
      },
    },
  });

  if (!user) {
    const err = new Error('User not found') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  const primaryMembership = user.tenantMemberships[0] ?? null;

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    platformRole: user.platformRole,
    redirectTo: resolveDefaultDashboard(user.platformRole),
    tenant: primaryMembership
      ? {
          id: primaryMembership.tenant.id,
          name: primaryMembership.tenant.name,
          slug: primaryMembership.tenant.slug,
          role: primaryMembership.role,
          allowedModules: primaryMembership.allowedModules,
          subscriptionStatus: primaryMembership.tenant.subscription?.status ?? 'SUSPENDED',
          subscriptionPlan: primaryMembership.tenant.subscription?.plan ?? 'MONTHLY',
        }
      : null,
  };
}
