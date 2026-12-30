import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
});

export type UploadCategory =
  | 'platform_branding'
  | 'platform_avatar'
  | 'studio_client'
  | 'studio_project'
  | 'community_avatar'
  | 'community_project'
  | 'business_logo'
  | 'business_product'
  | 'business_production'
  | 'business_receipt'
  | 'business_return'
  | 'business_staff';

const BUSINESS_CATEGORIES = new Set<UploadCategory>([
  'business_logo',
  'business_product',
  'business_production',
  'business_receipt',
  'business_return',
  'business_staff',
]);

export function isBusinessCategory(category: UploadCategory): boolean {
  return BUSINESS_CATEGORIES.has(category);
}

/**
 * Resolves a clean, predictable, scalable Cloudinary folder hierarchy:
 * - codex-universe/platform/{branding|avatars}
 * - codex-universe/studio/{clients|projects}
 * - codex-universe/community/{avatars|projects}
 * - codex-universe/businesses/{tenantSlug}/{branding|products|production|receipts|returns|staff}
 */
export function resolveUploadFolder(category: UploadCategory, tenantSlug?: string): string {
  switch (category) {
    case 'platform_branding':
      return 'codex-universe/platform/branding';
    case 'platform_avatar':
      return 'codex-universe/platform/avatars';
    case 'studio_client':
      return 'codex-universe/studio/clients';
    case 'studio_project':
      return 'codex-universe/studio/projects';
    case 'community_avatar':
      return 'codex-universe/community/avatars';
    case 'community_project':
      return 'codex-universe/community/projects';
    case 'business_logo':
      return `codex-universe/businesses/${tenantSlug}/branding`;
    case 'business_product':
      return `codex-universe/businesses/${tenantSlug}/products`;
    case 'business_production':
      return `codex-universe/businesses/${tenantSlug}/production`;
    case 'business_receipt':
      return `codex-universe/businesses/${tenantSlug}/receipts`;
    case 'business_return':
      return `codex-universe/businesses/${tenantSlug}/returns`;
    case 'business_staff':
      return `codex-universe/businesses/${tenantSlug}/staff`;
  }
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME &&
      env.CLOUDINARY_API_KEY &&
      env.CLOUDINARY_API_SECRET
  );
}

export async function uploadImageBuffer(
  buffer: Buffer,
  options: {
    folder: string;
    tags?: string[];
  }
): Promise<{ url: string; publicId: string; folder: string; width: number; height: number; bytes: number }> {
  if (!isCloudinaryConfigured()) {
    const err = new Error(
      'Cloudinary is not fully configured. Make sure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are set in backend/.env'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder,
        tags: options.tags ?? ['codex-universe'],
        resource_type: 'image',
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
      },
      (error, result) => {
        if (error || !result) {
          reject(error || new Error('Cloudinary upload failed'));
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          folder: options.folder,
          width: result.width,
          height: result.height,
          bytes: result.bytes,
        });
      }
    );
    stream.end(buffer);
  });
}

export async function deleteCloudinaryAsset(publicId: string): Promise<void> {
  if (!isCloudinaryConfigured()) return;
  await cloudinary.uploader.destroy(publicId);
}
