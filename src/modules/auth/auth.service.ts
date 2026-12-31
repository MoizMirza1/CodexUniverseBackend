import crypto from 'crypto';
import { PlatformRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { hashPassword, verifyPassword } from '../../lib/password';
import { signAccessToken } from '../../lib/jwt';
import { cache } from '../../lib/cache';
import {
  assertAccountNotLocked,
  clearFailedLogins,
  recordFailedLogin,
  revokeUserSessions,
} from '../../lib/security';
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

function assertPortalAccess(platformRole: PlatformRole, portal?: 'admin' | 'business' | 'community') {
  if (!portal) return;

  const adminRoles: PlatformRole[] = [
    PlatformRole.SUPER_ADMIN,
    PlatformRole.STUDIO_ADMIN,
    PlatformRole.STUDIO_MEMBER,
  ];
  const businessRoles: PlatformRole[] = [PlatformRole.TENANT_USER, PlatformRole.SUPER_ADMIN];
  const communityRoles: PlatformRole[] = [
    PlatformRole.COMMUNITY_ADMIN,
    PlatformRole.COMMUNITY_MEMBER,
    PlatformRole.SUPER_ADMIN,
  ];

  const allowed =
    (portal === 'admin' && adminRoles.includes(platformRole)) ||
    (portal === 'business' && businessRoles.includes(platformRole)) ||
    (portal === 'community' && communityRoles.includes(platformRole));

  if (!allowed) {
    const err = new Error(
      `Access denied: This account is not authorized for the ${portal} portal.`
    ) as Error & { status?: number };
    err.status = 403;
    throw err;
  }
}

export async function loginUser(input: LoginInput) {
  const normalizedEmail = input.email.toLowerCase().trim();
  await assertAccountNotLocked(normalizedEmail);

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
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

  // Pre-computed dummy bcrypt hash to prevent timing-based email enumeration
  const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8u1lF8sW6g5Q5lM1j5q5X5Z5Z5Z5Z.';

  if (!user || !user.isActive) {
    await verifyPassword(input.password, DUMMY_HASH);
    await recordFailedLogin(normalizedEmail);
    const err = new Error('Invalid email or password') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    const attempts = await recordFailedLogin(normalizedEmail);
    if (attempts >= 5) {
      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: 'LOGIN_ACCOUNT_LOCKED',
          metadata: { email: normalizedEmail, failedAttempts: attempts },
        },
      });
    }
    const err = new Error('Invalid email or password') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  await clearFailedLogins(normalizedEmail);
  assertPortalAccess(user.platformRole, input.portal);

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

  const redirectTo =
    input.portal === 'admin'
      ? '/super-admin'
      : input.portal === 'business'
      ? '/erp'
      : input.portal === 'community'
      ? '/community'
      : resolveDefaultDashboard(user.platformRole);

  const ssoCode =
    redirectTo === '/erp' || redirectTo === '/community'
      ? crypto.randomBytes(24).toString('hex')
      : null;

  if (ssoCode) {
    await cache.set(`sec:sso:${ssoCode}`, { token, redirectTo }, 60);
  }

  return {
    token,
    ssoCode,
    redirectTo,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      platformRole: user.platformRole,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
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
  const cacheKey = `auth:me:${userId}`;
  const cached = await cache.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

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

  const profile = {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    platformRole: user.platformRole,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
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

  await cache.set(cacheKey, profile, 30);
  return profile;
}

export async function updateUserProfile(
  userId: string,
  input: { fullName: string; avatarUrl?: string | null }
) {
  await prisma.user.update({
    where: { id: userId },
    data: {
      fullName: input.fullName.trim(),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
    },
  });

  await cache.del(`auth:me:${userId}`);
  await cache.del('super-admin:overview');
  return getCurrentUserProfile(userId);
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    const err = new Error('User not found') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    const err = new Error('Current password is incorrect') as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });

  await revokeUserSessions(userId);

  await prisma.auditLog.create({
    data: {
      actorId: userId,
      action: 'USER_PASSWORD_CHANGED',
    },
  });

  return { changed: true };
}

/**
 * Exchanges a 60-second single-use Redis SSO code atomically (GETDEL) for the user's JWT
 * so Universal Login works seamlessly across separate Vercel domains without replay races.
 */
export async function exchangeSsoCode(code: string) {
  const key = `sec:sso:${code}`;
  const payload = await cache.getAndDel<{ token: string; redirectTo: string }>(key);
  if (!payload) {
    const err = new Error('SSO session expired or already used. Please sign in again.') as Error & {
      status?: number;
    };
    err.status = 401;
    throw err;
  }

  return payload;
}
