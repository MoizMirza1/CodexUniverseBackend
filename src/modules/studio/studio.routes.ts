import { Router } from 'express';
import { PlatformRole } from '@prisma/client';
import { requireAuth } from '../../middleware/auth.middleware';
import { requirePlatformRoles } from '../../middleware/rbac.middleware';
import { prisma } from '../../lib/prisma';

const router = Router();

router.use(requireAuth);
router.use(requirePlatformRoles(PlatformRole.STUDIO_ADMIN, PlatformRole.STUDIO_MEMBER));

router.get('/projects', async (_req, res, next) => {
  try {
    const projects = await prisma.studioProject.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data: projects });
  } catch (err) {
    next(err);
  }
});

export default router;
