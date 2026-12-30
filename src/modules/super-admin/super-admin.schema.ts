import { z } from 'zod';
import {
  LeadStatus,
  PaymentMethod,
  PlatformRole,
  SubscriptionPlan,
  SubscriptionStatus,
} from '@prisma/client';

export const createTenantSchema = z.object({
  brandName: z.string().min(2, 'Business name is required'),
  industry: z.string().default('CLOTHING_FASHION'),
  ownerName: z.string().min(2, 'Owner name is required'),
  ownerEmail: z.string().email('Valid owner email is required'),
  ownerPassword: z.string().min(6, 'Password must be at least 6 characters'),
  plan: z.nativeEnum(SubscriptionPlan).default(SubscriptionPlan.MONTHLY),
  monthlyPriceUsd: z.coerce.number().int().min(0).default(59),
  durationDays: z.coerce.number().int().min(1).default(30),
  maxStaff: z.coerce.number().int().min(1).default(5),
  enabledModules: z.array(z.string()).min(1).optional(),
});

export const updateTenantSchema = z.object({
  name: z.string().min(2).optional(),
  plan: z.nativeEnum(SubscriptionPlan).optional(),
  monthlyPriceUsd: z.coerce.number().int().min(0).optional(),
  maxStaff: z.coerce.number().int().min(1).optional(),
  enabledModules: z.array(z.string()).min(1).optional(),
});

export const updateSubscriptionStatusSchema = z.object({
  status: z.nativeEnum(SubscriptionStatus),
});

export const renewSubscriptionSchema = z.object({
  extendDays: z.coerce.number().int().min(1).default(30),
  recordPayment: z.boolean().default(false),
  amountUsd: z.coerce.number().int().min(0).optional(),
  method: z.nativeEnum(PaymentMethod).default(PaymentMethod.BANK_TRANSFER),
  referenceNo: z.string().optional(),
  notes: z.string().optional(),
});

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Password must be at least 6 characters'),
});

export const recordPaymentSchema = z.object({
  tenantId: z.string().min(1, 'Tenant is required'),
  amountUsd: z.coerce.number().int().min(1, 'Amount must be greater than 0'),
  method: z.nativeEnum(PaymentMethod).default(PaymentMethod.BANK_TRANSFER),
  referenceNo: z.string().optional(),
  notes: z.string().optional(),
  autoExtendDays: z.coerce.number().int().min(0).default(30),
});

export const createStudioLeadSchema = z.object({
  contactName: z.string().min(2, 'Contact name is required'),
  businessName: z.string().min(2, 'Business name is required'),
  contactInfo: z.string().min(3, 'Phone or email is required'),
  source: z.string().default('LinkedIn'),
  assignedTo: z.string().min(2, 'Assignee is required'),
  status: z.nativeEnum(LeadStatus).default(LeadStatus.NEW),
  notes: z.string().optional(),
});

export const updateStudioLeadSchema = z.object({
  status: z.nativeEnum(LeadStatus).optional(),
  assignedTo: z.string().min(2).optional(),
  notes: z.string().optional(),
});

export const createStudioProjectSchema = z.object({
  clientName: z.string().min(2, 'Client name is required'),
  projectTitle: z.string().min(2, 'Project title is required'),
  source: z.string().default('Direct'),
  assignedTo: z.string().min(2, 'Assignee is required'),
  status: z.string().default('IN_PROGRESS'),
  budgetUsd: z.coerce.number().int().min(0).default(0),
  paidUsd: z.coerce.number().int().min(0).default(0),
});

export const updateStudioProjectSchema = z.object({
  status: z.string().optional(),
  assignedTo: z.string().optional(),
  budgetUsd: z.coerce.number().int().min(0).optional(),
  paidUsd: z.coerce.number().int().min(0).optional(),
});

export const createTeamMemberSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  platformRole: z.enum([
    PlatformRole.SUPER_ADMIN,
    PlatformRole.STUDIO_ADMIN,
    PlatformRole.STUDIO_MEMBER,
    PlatformRole.COMMUNITY_ADMIN,
  ]),
});

export const updateTeamMemberSchema = z.object({
  platformRole: z
    .enum([
      PlatformRole.SUPER_ADMIN,
      PlatformRole.STUDIO_ADMIN,
      PlatformRole.STUDIO_MEMBER,
      PlatformRole.COMMUNITY_ADMIN,
    ])
    .optional(),
  isActive: z.boolean().optional(),
});

export const updateCommunitySettingsSchema = z.object({
  registrationMode: z.enum(['WAITLIST', 'OPEN', 'CLOSED']),
});
