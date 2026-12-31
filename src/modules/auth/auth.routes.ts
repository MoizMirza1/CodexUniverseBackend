import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { authRateLimiter } from '../../middleware/rateLimit.middleware';
import {
  handleChangePassword,
  handleLogin,
  handleLogout,
  handleMe,
  handleSsoExchange,
  handleUpdateProfile,
} from './auth.controller';

const router = Router();

router.post('/login', authRateLimiter, handleLogin);
router.post('/sso-exchange', authRateLimiter, handleSsoExchange);
router.post('/logout', handleLogout);
router.get('/me', requireAuth, handleMe);
router.patch('/profile', requireAuth, handleUpdateProfile);
router.post('/change-password', requireAuth, handleChangePassword);

export default router;
