import { NextFunction, Request, Response } from 'express';
import { changePasswordSchema, loginSchema, updateProfileSchema } from './auth.schema';
import {
  changeUserPassword,
  exchangeSsoCode,
  getCurrentUserProfile,
  loginUser,
  updateUserProfile,
} from './auth.service';
import { env } from '../../config/env';
import { verifyAccessToken } from '../../lib/jwt';
import { revokeUserSessions } from '../../lib/security';

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: (env.NODE_ENV === 'production' ? 'none' : 'lax') as 'none' | 'lax',
  secure: env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export async function handleLogin(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser(parsed);

    res.cookie('codex_token', result.token, COOKIE_OPTIONS);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleMe(req: Request, res: Response, next: NextFunction) {
  try {
    const profile = await getCurrentUserProfile(req.user!.userId);
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    const profile = await updateUserProfile(req.user!.userId, parsed);
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
}

export async function handleChangePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = changePasswordSchema.parse(req.body);
    const result = await changeUserPassword(
      req.user!.userId,
      parsed.currentPassword,
      parsed.newPassword
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleSsoExchange(req: Request, res: Response, next: NextFunction) {
  try {
    const code = String(req.body?.code || '');
    if (!code) {
      res.status(400).json({ success: false, message: 'SSO code is required' });
      return;
    }
    const result = await exchangeSsoCode(code);

    res.cookie('codex_token', result.token, COOKIE_OPTIONS);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleLogout(req: Request, res: Response) {
  try {
    const authHeader = req.headers.authorization;
    const cookieToken = req.cookies?.codex_token as string | undefined;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : cookieToken;

    if (token) {
      const decoded = verifyAccessToken(token);
      await revokeUserSessions(decoded.userId);
    }
  } catch {
    // Even if token is expired/invalid, always clear cookie cleanly
  }

  res.clearCookie('codex_token', {
    httpOnly: true,
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: env.NODE_ENV === 'production',
  });
  res.json({ success: true, message: 'Logged out successfully' });
}
