import { PrismaClient, PlatformRole, TenantRole, SubscriptionPlan, SubscriptionStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Codex Universe database...');

  const defaultPasswordHash = await bcrypt.hash('Codex@123', 10);

  // 1. Seed Platform Users (Super Admin, Studio, Community)
  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@codexuniverse.com' },
    update: {},
    create: {
      email: 'superadmin@codexuniverse.com',
      fullName: 'Founder (Super Admin)',
      passwordHash: defaultPasswordHash,
      platformRole: PlatformRole.SUPER_ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: 'anas@codexuniverse.com' },
    update: {},
    create: {
      email: 'anas@codexuniverse.com',
      fullName: 'Anas (Studio Admin)',
      passwordHash: defaultPasswordHash,
      platformRole: PlatformRole.STUDIO_ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: 'community@codexuniverse.com' },
    update: {},
    create: {
      email: 'community@codexuniverse.com',
      fullName: 'Ali Raza (Community Member)',
      passwordHash: defaultPasswordHash,
      platformRole: PlatformRole.COMMUNITY_MEMBER,
    },
  });

  // 2. Seed Business OS Tenants (Clothing Brands)
  const urbanThread = await prisma.tenant.upsert({
    where: { slug: 'urbanthread-apparel' },
    update: {},
    create: {
      name: 'UrbanThread Apparel',
      slug: 'urbanthread-apparel',
      industry: 'CLOTHING_FASHION',
      contactEmail: 'owner@urbanthread.com',
      subscription: {
        create: {
          plan: SubscriptionPlan.MONTHLY,
          status: SubscriptionStatus.ACTIVE,
          monthlyPriceUsd: 59,
          endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      },
    },
  });

  const knitCraft = await prisma.tenant.upsert({
    where: { slug: 'knitcraft-basics' },
    update: {},
    create: {
      name: 'KnitCraft Basics',
      slug: 'knitcraft-basics',
      industry: 'CLOTHING_FASHION',
      contactEmail: 'owner@knitcraft.com',
      subscription: {
        create: {
          plan: SubscriptionPlan.TRIAL_14_DAYS,
          status: SubscriptionStatus.SUSPENDED,
          monthlyPriceUsd: 0,
          endsAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
      },
    },
  });

  // 3. Seed Tenant Admin & Staff Users
  const brandOwner = await prisma.user.upsert({
    where: { email: 'owner@urbanthread.com' },
    update: {},
    create: {
      email: 'owner@urbanthread.com',
      fullName: 'Hamza Khan (UrbanThread Owner)',
      passwordHash: defaultPasswordHash,
      platformRole: PlatformRole.TENANT_USER,
    },
  });

  const brandStaff = await prisma.user.upsert({
    where: { email: 'staff@urbanthread.com' },
    update: {},
    create: {
      email: 'staff@urbanthread.com',
      fullName: 'Bilal Ahmed (Order Operator)',
      passwordHash: defaultPasswordHash,
      platformRole: PlatformRole.TENANT_USER,
    },
  });

  const suspendedOwner = await prisma.user.upsert({
    where: { email: 'owner@knitcraft.com' },
    update: {},
    create: {
      email: 'owner@knitcraft.com',
      fullName: 'Usman Tariq (Suspended Brand)',
      passwordHash: defaultPasswordHash,
      platformRole: PlatformRole.TENANT_USER,
    },
  });

  // 4. Attach Tenant Memberships
  const allErpModules = [
    'dashboard', 'products', 'inventory', 'orders', 'customers',
    'suppliers', 'production', 'courier', 'cod', 'returns',
    'finance', 'marketing', 'reports', 'employees',
  ];

  await prisma.tenantMembership.upsert({
    where: { userId_tenantId: { userId: brandOwner.id, tenantId: urbanThread.id } },
    update: {},
    create: {
      userId: brandOwner.id,
      tenantId: urbanThread.id,
      role: TenantRole.TENANT_ADMIN,
      allowedModules: allErpModules,
    },
  });

  await prisma.tenantMembership.upsert({
    where: { userId_tenantId: { userId: brandStaff.id, tenantId: urbanThread.id } },
    update: {},
    create: {
      userId: brandStaff.id,
      tenantId: urbanThread.id,
      role: TenantRole.TENANT_STAFF,
      allowedModules: ['dashboard', 'products', 'inventory', 'orders', 'production', 'courier'],
    },
  });

  await prisma.tenantMembership.upsert({
    where: { userId_tenantId: { userId: suspendedOwner.id, tenantId: knitCraft.id } },
    update: {},
    create: {
      userId: suspendedOwner.id,
      tenantId: knitCraft.id,
      role: TenantRole.TENANT_ADMIN,
      allowedModules: allErpModules,
    },
  });

  // 5. Seed Sample Studio Projects
  const existingProjects = await prisma.studioProject.count();
  if (existingProjects === 0) {
    await prisma.studioProject.createMany({
      data: [
        {
          clientName: 'Bistro 42',
          projectTitle: 'Restaurant Website & Menu CMS',
          source: 'LinkedIn (Farhan)',
          assignedTo: 'Anas, Taha',
          status: 'IN_PROGRESS',
          budgetUsd: 1200,
        },
        {
          clientName: 'Luxe Threads',
          projectTitle: 'WordPress E-Commerce Store',
          source: 'Instagram (Huzaifa)',
          assignedTo: 'Founder, Anas',
          status: 'QA_REVIEW',
          budgetUsd: 850,
        },
      ],
    });
  }

  // 6. Initial Audit Log
  await prisma.auditLog.create({
    data: {
      actorId: superAdmin.id,
      action: 'SYSTEM_SEED_COMPLETED',
      metadata: { seededTenants: 2 },
    },
  });

  console.log('Seed completed! Default password for all dummy accounts: Codex@123');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
