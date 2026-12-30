import { z } from 'zod';
import { strongPasswordSchema } from '../../lib/security';

export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  portal: z.enum(['admin', 'business', 'community']).optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(80),
  avatarUrl: z.string().url().nullable().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6, 'Current password is required'),
  newPassword: strongPasswordSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
