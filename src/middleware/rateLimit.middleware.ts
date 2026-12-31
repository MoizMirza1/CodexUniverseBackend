import { rateLimit, Store, IncrementResponse } from 'express-rate-limit';
import { cache } from '../lib/cache';

/**
 * Distributed Redis-backed rate limit store (persists across Vercel Serverless instances).
 */
class HybridRateLimitStore implements Store {
  public prefix: string;
  private windowSec: number;

  constructor(prefix: string, windowMs: number) {
    this.prefix = prefix;
    this.windowSec = Math.max(1, Math.ceil(windowMs / 1000));
  }

  async increment(key: string): Promise<IncrementResponse> {
    const { count, ttlRemainingSec } = await cache.incr(
      `rl:${this.prefix}:${key}`,
      this.windowSec
    );
    return {
      totalHits: count,
      resetTime: new Date(Date.now() + ttlRemainingSec * 1000),
    };
  }

  async decrement(key: string): Promise<void> {
    await cache.del(`rl:${this.prefix}:${key}`);
  }

  async resetKey(key: string): Promise<void> {
    await cache.del(`rl:${this.prefix}:${key}`);
  }
}

/**
 * General API rate limiter: 200 req/min per IP (Redis-backed across serverless instances).
 */
export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  store: new HybridRateLimitStore('api', 60 * 1000),
  message: {
    success: false,
    message: 'Too many requests. Please wait a moment and try again.',
  },
});

/**
 * Strict Auth rate limiter: 20 req / 15 min per IP on /login & /sso-exchange.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  store: new HybridRateLimitStore('auth', 15 * 60 * 1000),
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in 15 minutes.',
  },
});
