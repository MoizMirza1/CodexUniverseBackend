import { NextFunction, Request, Response } from 'express';
import { AuthTokenPayload, verifyAccessToken } from '../lib/jwt';
import { isTokenRevoked } from '../lib/security';

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload & { iat?: number };
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    const cookieToken = req.cookies?.codex_token as string | undefined;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : cookieToken;

    if (!token) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    const decoded = verifyAccessToken(token) as AuthTokenPayload & { iat?: number };

    // Instant Redis Session Kill-Switch check
    if (await isTokenRevoked(decoded.userId, decoded.iat)) {
      res.status(401).json({
        success: false,
        message: 'Session has been revoked. Please sign in again.',
      });
      return;
    }

    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired session token' });
  }
}
