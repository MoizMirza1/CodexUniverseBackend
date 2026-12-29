import { Router } from 'express';
import { PlatformRole } from '@prisma/client';
import { requireAuth } from '../../middleware/auth.middleware';
import { requirePlatformRoles } from '../../middleware/rbac.middleware';

const router = Router();

router.use(requireAuth);
router.use(requirePlatformRoles(PlatformRole.COMMUNITY_ADMIN, PlatformRole.COMMUNITY_MEMBER));

router.get('/overview', (req, res) => {
  res.json({
    success: true,
    data: {
      member: {
        fullName: req.user!.fullName,
        role: req.user!.platformRole,
        impactPassportId: 'CX-IP-2026-0042',
      },
      stats: {
        verifiedProjects: 3,
        mentorScore: '4.9 / 5',
        completedTracks: 2,
      },
    },
  });
});

export default router;
