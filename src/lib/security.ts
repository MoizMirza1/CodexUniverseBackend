import { z } from 'zod';
import { cache } from './cache';

const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;
const LOCKOUT_WINDOW_SECONDS = 15 * 60; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;

/**
 * Strong password policy for new accounts, password resets, and password changes.
 */
export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

/**
 * Instant Session Kill-Switch: revokes all JWTs issued before the current second.
 * Uses whole seconds to match JWT `iat` precision and avoid sub-second false positives.
 */
export async function revokeUserSessions(userId: string): Promise<void> {
  const revokedAtSec = Math.floor(Date.now() / 1000);
  await cache.set(`sec:revoked:${userId}`, revokedAtSec, SEVEN_DAYS_SECONDS);
  await cache.del(`auth:me:${userId}`);
}

export async function isTokenRevoked(userId: string, tokenIatSeconds?: number): Promise<boolean> {
  const revokedAtSec = await cache.get<number>(`sec:revoked:${userId}`);
  if (!revokedAtSec) return false;
  if (!tokenIatSeconds) return true;
  return tokenIatSeconds < revokedAtSec;
}

/**
 * Per-account brute-force lockout (5 failed attempts -> 15 min temporary lock).
 */
export async function assertAccountNotLocked(email: string): Promise<void> {
  const key = `sec:fail:${email.toLowerCase().trim()}`;
  const attempts = (await cache.get<number>(key)) ?? 0;
  if (attempts >= MAX_FAILED_ATTEMPTS) {
    const err = new Error(
      'Account temporarily locked due to multiple failed login attempts. Try again in 15 minutes.'
    ) as Error & { status?: number };
    err.status = 429;
    throw err;
  }
}

export async function recordFailedLogin(email: string): Promise<number> {
  const key = `sec:fail:${email.toLowerCase().trim()}`;
  const { count } = await cache.incr(key, LOCKOUT_WINDOW_SECONDS);
  return count;
}

export async function clearFailedLogins(email: string): Promise<void> {
  await cache.del(`sec:fail:${email.toLowerCase().trim()}`);
}
