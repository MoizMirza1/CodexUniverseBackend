import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { handleLogin, handleLogout, handleMe } from './auth.controller';

const router = Router();

router.post('/login', handleLogin);
router.post('/logout', handleLogout);
router.get('/me', requireAuth, handleMe);

export default router;
