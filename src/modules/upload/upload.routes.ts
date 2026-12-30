import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.middleware';
import { isCloudinaryConfigured, uploadImageBuffer } from '../../lib/cloudinary';

const router = Router();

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

router.use(requireAuth);

router.get('/status', (_req, res) => {
  res.json({
    success: true,
    data: { configured: isCloudinaryConfigured() },
  });
});

router.post('/image', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, message: 'Image file is required (field name: file)' });
      return;
    }

    const scope = typeof req.body?.folder === 'string' && req.body.folder.trim()
      ? req.body.folder.trim().replace(/[^a-zA-Z0-9/_-]/g, '')
      : 'general';

    const folder = req.user?.tenantId
      ? `codex-universe/tenants/${req.user.tenantId}/${scope}`
      : `codex-universe/${scope}`;

    const result = await uploadImageBuffer(req.file.buffer, folder);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
