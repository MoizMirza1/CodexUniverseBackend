import jwt, { SignOptions } from 'jsonwebtoken';
import { PlatformRole, TenantRole } from '@prisma/client';
import { env } from '../config/env';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole;
  tenantId: string | null;
  tenantRole: TenantRole | null;
}

export function signAccessToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifyAccessToken(token: string): AuthTokenPayload & { iat?: number; exp?: number } {
  return jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
  }) as AuthTokenPayload & { iat?: number; exp?: number };
}
