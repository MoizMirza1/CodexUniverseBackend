import { Router, Request } from 'express';
import multer from 'multer';
import { PlatformRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { prisma } from '../../lib/prisma';
import {
  deleteCloudinaryAsset,
  isBusinessCategory,
  isCloudinaryConfigured,
  resolveUploadFolder,
  UploadCategory,
  uploadImageBuffer,
} from '../../lib/cloudinary';

const router = Router();

const categorySchema = z.enum([
  'platform_branding',
  'platform_avatar',
  'studio_client',
  'studio_project',
  'community_avatar',
  'community_project',
  'business_logo',
  'business_product',
  'business_production',
  'business_receipt',
  'business_return',
  'business_staff',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max per image
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

async function resolveFolderAndTags(req: Request, category: UploadCategory) {
  let tenantSlug: string | undefined;

  if (isBusinessCategory(category)) {
    const targetTenantId =
      req.user!.platformRole === PlatformRole.SUPER_ADMIN
        ? ((req.body?.tenantId as string | undefined) || (req.query.tenantId as string | undefined) || req.user!.tenantId)
        : req.user!.tenantId;

    if (!targetTenantId) {
      const err = new Error('Business tenant workspace is required for this upload category') as Error & {
        status?: number;
      };
      err.status = 400;
      throw err;
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: targetTenantId },
      select: { slug: true },
    });

    if (!tenant) {
      const err = new Error('Target business tenant not found') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    tenantSlug = tenant.slug;
  }

  const folder = resolveUploadFolder(category, tenantSlug);
  const tags = ['codex-universe', category, ...(tenantSlug ? [tenantSlug] : [])];

  return { folder, tags, tenantSlug };
}

router.use(requireAuth);

router.get('/status', (_req, res) => {
  res.json({
    success: true,
    data: { configured: isCloudinaryConfigured() },
  });
});

// Single image upload (logo, avatar, receipt, etc.)
router.post('/image', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, message: 'Image file is required (field name: file)' });
      return;
    }

    const category = categorySchema.parse(req.body?.category || 'platform_branding');
    const { folder, tags } = await resolveFolderAndTags(req, category);
    const result = await uploadImageBuffer(req.file.buffer, { folder, tags });

    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// Multi-image upload (up to 8 images — ideal for clothing product galleries)
router.post('/images', upload.array('files', 8), async (req, res, next) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    if (!files || files.length === 0) {
      res.status(400).json({ success: false, message: 'At least one image file is required (field name: files)' });
      return;
    }

    const category = categorySchema.parse(req.body?.category || 'business_product');
    const { folder, tags } = await resolveFolderAndTags(req, category);

    const results = await Promise.all(
      files.map((f) => uploadImageBuffer(f.buffer, { folder, tags }))
    );

    res.status(201).json({ success: true, data: results });
  } catch (err) {
    next(err);
  }
});

// Delete asset with tenant ownership protection
router.delete('/asset', async (req, res, next) => {
  try {
    const publicId = z.string().min(1).parse(req.body?.publicId);

    // Non-Super-Admin users can only delete assets inside their own business folder
    if (req.user!.platformRole !== PlatformRole.SUPER_ADMIN) {
      if (!req.user!.tenantId) {
        res.status(403).json({ success: false, message: 'Forbidden' });
        return;
      }
      const tenant = await prisma.tenant.findUnique({
        where: { id: req.user!.tenantId },
        select: { slug: true },
      });
      if (!tenant || !publicId.startsWith(`codex-universe/businesses/${tenant.slug}/`)) {
        res.status(403).json({ success: false, message: 'Forbidden: Asset belongs to another workspace' });
        return;
      }
    }

    await deleteCloudinaryAsset(publicId);
    res.json({ success: true, message: 'Asset deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
