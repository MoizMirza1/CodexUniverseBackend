import Redis from 'ioredis';
import { env } from '../config/env';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

class HybridCache {
  private redis: Redis | null = null;
  private memory = new Map<string, MemoryEntry>();

  constructor() {
    if (env.REDIS_URL) {
      try {
        this.redis = new Redis(env.REDIS_URL, {
          maxRetriesPerRequest: 2,
          enableReadyCheck: true,
          lazyConnect: true,
        });
        this.redis.on('error', (err) => {
          console.warn('[Cache] Redis warning, falling back to memory:', err.message);
        });
      } catch {
        this.redis = null;
      }
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.redis) {
      try {
        const raw = await this.redis.get(key);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        // Fallback to memory
      }
    }

    const entry = this.memory.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memory.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds = 30): Promise<void> {
    const serialized = JSON.stringify(value);
    if (this.redis) {
      try {
        await this.redis.set(key, serialized, 'EX', ttlSeconds);
        return;
      } catch {
        // Fallback to memory
      }
    }

    this.memory.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  /**
   * Atomic get-and-delete (Redis GETDEL) to prevent replay race conditions on single-use SSO codes.
   */
  async getAndDel<T>(key: string): Promise<T | null> {
    if (this.redis) {
      try {
        const raw = await this.redis.getdel(key);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        // Fallback to memory
      }
    }

    const entry = this.memory.get(key);
    this.memory.delete(key);
    if (!entry || Date.now() > entry.expiresAt) return null;
    return JSON.parse(entry.value) as T;
  }

  /**
   * Atomic increment with TTL (Redis INCR + EXPIRE on first hit) for brute-force & rate limiting.
   */
  async incr(key: string, ttlSeconds: number): Promise<{ count: number; ttlRemainingSec: number }> {
    if (this.redis) {
      try {
        const count = await this.redis.incr(key);
        if (count === 1) {
          await this.redis.expire(key, ttlSeconds);
        }
        const ttl = await this.redis.ttl(key);
        return { count, ttlRemainingSec: ttl > 0 ? ttl : ttlSeconds };
      } catch {
        // Fallback to memory
      }
    }

    const now = Date.now();
    const existing = this.memory.get(key);
    if (!existing || now > existing.expiresAt) {
      this.memory.set(key, { value: '1', expiresAt: now + ttlSeconds * 1000 });
      return { count: 1, ttlRemainingSec: ttlSeconds };
    }
    const next = Number(existing.value) + 1;
    this.memory.set(key, { value: String(next), expiresAt: existing.expiresAt });
    return { count: next, ttlRemainingSec: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)) };
  }

  async del(key: string): Promise<void> {
    this.memory.delete(key);
    if (this.redis) {
      try {
        await this.redis.del(key);
      } catch {
        // Ignore
      }
    }
  }

  async delByPrefix(prefix: string): Promise<void> {
    for (const k of this.memory.keys()) {
      if (k.startsWith(prefix)) this.memory.delete(k);
    }
    if (this.redis) {
      try {
        const keys = await this.redis.keys(`${prefix}*`);
        if (keys.length) await this.redis.del(...keys);
      } catch {
        // Ignore
      }
    }
  }

  getMode(): 'redis' | 'memory' {
    return this.redis ? 'redis' : 'memory';
  }
}

export const cache = new HybridCache();
