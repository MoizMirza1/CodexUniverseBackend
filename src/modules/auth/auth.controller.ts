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
import { revokeUserSessions } from '../../lib/security';

export async function handleLogin(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser(parsed);

    res.cookie('codex_token', result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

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

    res.cookie('codex_token', result.token, {
      httpOnly: true,
      sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleLogout(req: Request, res: Response) {
  if (req.user?.userId) {
    await revokeUserSessions(req.user.userId);
  }
  res.clearCookie('codex_token');
  res.json({ success: true, message: 'Logged out successfully' });
}
