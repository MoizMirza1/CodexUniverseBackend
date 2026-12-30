import { Router } from 'express';
import { cache } from '../lib/cache';
import authRoutes from '../modules/auth/auth.routes';
import superAdminRoutes from '../modules/super-admin/super-admin.routes';
import studioRoutes from '../modules/studio/studio.routes';
import erpRoutes from '../modules/erp/erp.routes';
import communityRoutes from '../modules/community/community.routes';
import uploadRoutes from '../modules/upload/upload.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    service: 'codex-universe-backend',
    cacheMode: cache.getMode(),
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/super-admin', superAdminRoutes);
router.use('/studio', studioRoutes);
router.use('/erp', erpRoutes);
router.use('/community', communityRoutes);
router.use('/upload', uploadRoutes);

export default router;
