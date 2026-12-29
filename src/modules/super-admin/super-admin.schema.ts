import { z } from 'zod';
import { SubscriptionPlan, SubscriptionStatus } from '@prisma/client';

export const createTenantSchema = z.object({
  brandName: z.string().min(2, 'Brand name is required'),
  ownerName: z.string().min(2, 'Owner name is required'),
  ownerEmail: z.string().email('Valid owner email is required'),
  ownerPassword: z.string().min(6).default('Codex@123'),
  plan: z.nativeEnum(SubscriptionPlan).default(SubscriptionPlan.MONTHLY),
  monthlyPriceUsd: z.coerce.number().int().min(0).default(59),
  durationDays: z.coerce.number().int().min(1).default(30),
});

export const updateSubscriptionStatusSchema = z.object({
  status: z.nativeEnum(SubscriptionStatus),
});
