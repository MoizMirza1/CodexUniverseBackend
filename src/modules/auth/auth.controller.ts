import { NextFunction, Request, Response } from 'express';
import { loginSchema } from './auth.schema';
import { getCurrentUserProfile, loginUser } from './auth.service';
import { env } from '../../config/env';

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

export function handleLogout(_req: Request, res: Response) {
  res.clearCookie('codex_token');
  res.json({ success: true, message: 'Logged out successfully' });
}
