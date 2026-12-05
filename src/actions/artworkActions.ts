'use server';

import { requireAuth } from '@/lib/security/authGuard';
import { requireAdminSession } from '@/lib/auth';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { sanitizeText, sanitizeClientError } from '@/lib/security/validators';
import { securityLogger } from '@/lib/security/logger';
import { checkFreemiumStatus } from '@/lib/freemium/check';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const safeAssetUrlSchema = z
  .string()
  .refine(
    (val) => {
      if (!val || !val.trim()) return false;
      const trimmed = val.trim();
      if (trimmed.startsWith('/')) return true;
      try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Invalid image URL' }
  );

const optionalPositiveIntSchema = z.preprocess(
  (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined),
  z.number().int().positive().nullable().optional()
);

const optionalPositiveFloatSchema = z.preprocess(
  (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined),
  z.number().positive().nullable().optional()
);

const optionalExternalLinkSchema = z.preprocess(
  (v) => {
    if (typeof v !== 'string') return v;
    const trimmed = v.trim();
    if (!trimmed) return '';
    if (!/^https?:\/\//i.test(trimmed) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
      return `https://${trimmed}`;
    }
    return trimmed;
  },
  z
    .string()
    .url('Related link must be a valid URL starting with https:// or http://')
    .max(500, 'Related link must be 500 characters or less')
    .or(z.literal(''))
    .nullable()
    .optional()
);

const createArtworkSchema = z.object({
  userId: z.string().uuid('Invalid user ID').optional(),
  title: z.string().min(1, 'Title is required').max(255, 'Title must be 255 characters or less'),
  artType: z.string().min(1, 'Art medium is required').max(100, 'Medium must be 100 characters or less'),
  artistName: z.string().max(255, 'Artist name must be 255 characters or less'),
  description: z.string().max(5000, 'Description cannot exceed 5000 characters').nullable().optional(),
  externalLink: optionalExternalLinkSchema,
  imageUrl: safeAssetUrlSchema,
  imageUrlFull: safeAssetUrlSchema.nullable().optional(),
  additionalImages: z.array(safeAssetUrlSchema).optional(),
  additionalImagesFull: z.array(safeAssetUrlSchema).optional(),
  imageWidth: optionalPositiveIntSchema,
  imageHeight: optionalPositiveIntSchema,
  aspectRatio: optionalPositiveFloatSchema,
  price: z.number().nonnegative('Price cannot be negative').nullable().optional(),
  year: z.string().max(20, 'Year must be 20 characters or less').nullable().optional(),
  dimensions: z.string().max(100, 'Dimensions must be 100 characters or less').nullable().optional(),
  width: z.string().max(50, 'Width must be 50 characters or less').nullable().optional(),
  height: z.string().max(50, 'Height must be 50 characters or less').nullable().optional(),
  location: z.string().max(100, 'Location must be 100 characters or less').nullable().optional(),
  style: z.string().max(100, 'Style must be 100 characters or less').nullable().optional(),
  tags: z.array(z.string().max(100)).optional(),
  collection: z.string().max(100, 'Collection must be 100 characters or less').nullable().optional(),
  priceVisibility: z.string().max(50).nullable().optional(),
  isPublished: z.boolean().optional(),
  status: z.string().max(50).nullable().optional(),
});

const updateArtworkSchema = createArtworkSchema.partial();
const uuidSchema = z.string().uuid('Invalid ID');

export interface CreateArtworkData {
  userId?: string;
  title: string;
  artType: string;
  artistName: string;
  description?: string;
  externalLink?: string;
  imageUrl: string;
  imageUrlFull?: string;
  additionalImages?: string[];
  additionalImagesFull?: string[];
  imageWidth?: number;
  imageHeight?: number;
  aspectRatio?: number;
  price?: number | null;
  year?: string;
  dimensions?: string;
  width?: string;
  height?: string;
  location?: string;
  style?: string;
  tags?: string[];
  collection?: string | null;
  priceVisibility?: string;
  isPublished?: boolean;
  status?: string;
}

export interface ArtworkMutationResult<T = any> {
  success: boolean;
  artwork?: T;
  error?: string;
}

function formatZodIssues(err: z.ZodError): string {
  const issues = err.issues || [];
  return issues.map((e) => e.message).filter(Boolean).join(', ') || 'Invalid artwork input.';
}

async function resolveArtworkActor() {
  try {
    const auth = await requireAuth({ requireActive: true });
    return {
      userId: auth.user.id,
      isAdmin: auth.profile.role === 'Admin',
      supabase: auth.profile.role === 'Admin' ? (getSupabaseAdmin() || auth.supabase) : auth.supabase,
    };
  } catch (authErr) {
    // Allow authenticated admin panel sessions using the admin session cookie
    try {
      const adminSession = await requireAdminSession();
      const adminClient = getSupabaseAdmin();
      if (adminSession && adminClient) {
        return {
          userId: adminSession.id,
          isAdmin: true,
          supabase: adminClient,
        };
      }
    } catch {
      // Fall through to report authErr cleanly
    }
    throw authErr;
  }
}

export async function createArtwork(data: CreateArtworkData): Promise<ArtworkMutationResult> {
  try {
    // 1. Strict Server Authentication (Prevents IDOR, never leaks raw #441)
    const { userId, isAdmin, supabase } = await resolveArtworkActor();

    // 2. Authoritative Ownership Validation
    let targetCreatorId = userId;
    if (isAdmin && data.userId && uuidSchema.safeParse(data.userId).success) {
      targetCreatorId = data.userId;
    }

    // 3. Server-Enforced Plan Upload Limits
    if (!isAdmin) {
      const freemiumStatus = await checkFreemiumStatus(userId);
      if (freemiumStatus.isLocked) {
        securityLogger.alert('FREEMIUM_LIMIT_BLOCKED', {
          userId,
          artworksUsed: freemiumStatus.artworksUsed,
        });
        return {
          success: false,
          error:
            freemiumStatus.reason ||
            'Artwork upload limit reached for your current plan. Upgrade to publish more.',
        };
      }
    }

    // 4. Rate Limiting
    const rateLimit = checkRateLimit(`artwork:create:${userId}`, {
      maxRequests: 30,
      windowSeconds: 3600,
    });
    if (!rateLimit.allowed) {
      securityLogger.alert('RATE_LIMIT_EXCEEDED_ARTWORK_CREATE', { userId });
      return {
        success: false,
        error: 'Upload limit reached. Please wait before publishing more pieces.',
      };
    }

    // 5. Schema Validation
    const parsed = createArtworkSchema.safeParse(data);
    if (!parsed.success) {
      return {
        success: false,
        error: `Validation Error: ${formatZodIssues(parsed.error)}`,
      };
    }

    const valid = parsed.data;

    // 6. Input Sanitization
    const sanitizedTitle = sanitizeText(valid.title, 255);
    const sanitizedArtistName = sanitizeText(valid.artistName, 255);
    const sanitizedDescription = valid.description ? sanitizeText(valid.description, 5000) : null;
    const sanitizedLocation = valid.location ? sanitizeText(valid.location, 100) : null;
    const sanitizedStyle = valid.style ? sanitizeText(valid.style, 100) : null;
    const sanitizedCollection = valid.collection ? sanitizeText(valid.collection, 100) : null;
    const sanitizedYear = valid.year ? sanitizeText(valid.year, 20) : null;

    // 7. Database Insertion
    const { data: inserted, error } = await (supabase.from('artworks') as any)
      .insert({
        creator_id: targetCreatorId,
        title: sanitizedTitle,
        art_type: valid.artType,
        artist_name: sanitizedArtistName,
        description: sanitizedDescription,
        external_link: valid.externalLink || null,
        image_url: valid.imageUrl,
        image_url_full: valid.imageUrlFull || null,
        additional_images: valid.additionalImages || [],
        additional_images_full: valid.additionalImagesFull || [],
        image_width: valid.imageWidth || null,
        image_height: valid.imageHeight || null,
        aspect_ratio: valid.aspectRatio || null,
        price: valid.price ?? null,
        status: valid.status || 'Available',
        year: sanitizedYear || null,
        dimensions: valid.dimensions || null,
        width: valid.width || null,
        height: valid.height || null,
        location: sanitizedLocation,
        style: sanitizedStyle,
        tags: valid.tags || [],
        collection: sanitizedCollection,
        price_visibility: valid.priceVisibility || 'Show Price',
        is_published: valid.isPublished !== undefined ? valid.isPublished : true,
      })
      .select('*')
      .single();

    if (error) {
      securityLogger.alert('ARTWORK_CREATE_DB_ERROR', { userId, error: error.message });
      return {
        success: false,
        error: sanitizeClientError(error, 'Failed to save artwork. Please review your details and try again.'),
      };
    }

    securityLogger.info('ARTWORK_CREATED', {
      artworkId: inserted?.id,
      creatorId: targetCreatorId,
      createdBy: userId,
    });

    revalidatePath('/portfolio');
    revalidatePath('/discovery');
    revalidatePath('/admin/artworks');

    return { success: true, artwork: inserted };
  } catch (err: unknown) {
    console.error('createArtwork error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to save artwork. Please sign in and try again.'),
    };
  }
}

export async function deleteArtwork(
  artworkId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { userId, isAdmin, supabase } = await resolveArtworkActor();

    if (!uuidSchema.safeParse(artworkId).success) {
      return { success: false, error: 'Validation Error: Invalid artwork ID' };
    }

    let query = (supabase.from('artworks') as any).delete().eq('id', artworkId);
    if (!isAdmin) {
      query = query.eq('creator_id', userId);
    }

    const { error } = await query;

    if (error) {
      securityLogger.alert('ARTWORK_DELETE_ERROR', { artworkId, userId, error: error.message });
      return { success: false, error: 'Failed to delete artwork.' };
    }

    securityLogger.info('ARTWORK_DELETED', { artworkId, deletedBy: userId });

    revalidatePath('/portfolio');
    revalidatePath('/discovery');
    revalidatePath('/admin/artworks');

    return { success: true };
  } catch (err: unknown) {
    console.error('deleteArtwork error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to delete artwork.'),
    };
  }
}

export async function updateArtwork(
  artworkId: string,
  data: Partial<CreateArtworkData> & { status?: string }
): Promise<ArtworkMutationResult> {
  try {
    const { userId, isAdmin, supabase } = await resolveArtworkActor();

    if (!uuidSchema.safeParse(artworkId).success) {
      return { success: false, error: 'Validation Error: Invalid artwork ID' };
    }

    const parsed = updateArtworkSchema.safeParse(data);
    if (!parsed.success) {
      return {
        success: false,
        error: `Validation Error: ${formatZodIssues(parsed.error)}`,
      };
    }

    const valid = parsed.data;
    const updateData: Record<string, any> = {};
    if (valid.title !== undefined) updateData.title = sanitizeText(valid.title, 255);
    if (valid.artType !== undefined) updateData.art_type = valid.artType;
    if (valid.artistName !== undefined) updateData.artist_name = sanitizeText(valid.artistName, 255);
    if (valid.description !== undefined) updateData.description = valid.description ? sanitizeText(valid.description, 5000) : null;
    if (valid.externalLink !== undefined) updateData.external_link = valid.externalLink || null;
    if (valid.imageUrl !== undefined) updateData.image_url = valid.imageUrl;
    if (valid.imageUrlFull !== undefined) updateData.image_url_full = valid.imageUrlFull || null;
    if (valid.additionalImages !== undefined) updateData.additional_images = valid.additionalImages;
    if (valid.additionalImagesFull !== undefined) updateData.additional_images_full = valid.additionalImagesFull;
    if (valid.imageWidth !== undefined) updateData.image_width = valid.imageWidth || null;
    if (valid.imageHeight !== undefined) updateData.image_height = valid.imageHeight || null;
    if (valid.aspectRatio !== undefined) updateData.aspect_ratio = valid.aspectRatio || null;
    if (valid.price !== undefined) updateData.price = valid.price ?? null;
    if (valid.status !== undefined) updateData.status = valid.status;
    if (valid.year !== undefined) updateData.year = valid.year ? sanitizeText(valid.year, 20) : null;
    if (valid.dimensions !== undefined) updateData.dimensions = valid.dimensions || null;
    if (valid.width !== undefined) updateData.width = valid.width || null;
    if (valid.height !== undefined) updateData.height = valid.height || null;
    if (valid.location !== undefined) updateData.location = valid.location ? sanitizeText(valid.location, 100) : null;
    if (valid.style !== undefined) updateData.style = valid.style ? sanitizeText(valid.style, 100) : null;
    if (valid.tags !== undefined) updateData.tags = valid.tags || [];
    if (valid.collection !== undefined) updateData.collection = valid.collection ? sanitizeText(valid.collection, 100) : null;
    if (valid.priceVisibility !== undefined) updateData.price_visibility = valid.priceVisibility;
    if (valid.isPublished !== undefined) updateData.is_published = valid.isPublished;

    let query = (supabase.from('artworks') as any).update(updateData).eq('id', artworkId);
    if (!isAdmin) {
      query = query.eq('creator_id', userId);
    }

    const { data: updated, error } = await query.select('*').maybeSingle();

    if (error) {
      securityLogger.alert('ARTWORK_UPDATE_ERROR', { artworkId, userId, error: error.message });
      return {
        success: false,
        error: sanitizeClientError(error, 'Failed to update artwork.'),
      };
    }

    securityLogger.info('ARTWORK_UPDATED', { artworkId, updatedBy: userId });

    revalidatePath('/portfolio');
    revalidatePath(`/artwork/${artworkId}`);
    revalidatePath('/discovery');
    revalidatePath('/admin/artworks');

    return { success: true, artwork: updated || undefined };
  } catch (err: unknown) {
    console.error('updateArtwork error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to update artwork. Please try again.'),
    };
  }
}

export interface BulkArtworkInput {
  title: string;
  artType: string;
  artistName: string;
  year?: string;
  price?: number | null;
  priceVisibility: string;
  status: string;
  collectionId?: string | null;
  collection?: string | null;
  dimensions?: string;
  width?: string;
  height?: string;
  style?: string;
  cardUrl: string;
  fullUrl: string;
  additionalImages?: string[];
  additionalImagesFull?: string[];
  imageWidth?: number;
  imageHeight?: number;
  aspectRatio?: number;
}

/**
 * Creates multiple artworks in a single atomic insert.
 * Rate-limited to 5 bulk operations per hour per user.
 * Enforces freemium quota before inserting.
 */
export async function createArtworksBulkAction(
  items: BulkArtworkInput[]
): Promise<{ success: boolean; count?: number; ids?: string[]; error?: string }> {
  try {
    if (!Array.isArray(items) || items.length === 0) {
      return { success: false, error: 'Please include at least one valid artwork to upload.' };
    }

    // 1. Authentication
    const { userId, isAdmin, supabase } = await resolveArtworkActor();

    // 2. Rate limiting
    const rateLimit = checkRateLimit(`artwork:bulk:${userId}`, {
      maxRequests: 5,
      windowSeconds: 3600,
    });
    if (!rateLimit.allowed) {
      securityLogger.alert('RATE_LIMIT_EXCEEDED_BULK_ARTWORK', { userId });
      return {
        success: false,
        error: 'Bulk upload limit reached. Please wait before uploading more.',
      };
    }

    // 3. Freemium quota check
    if (!isAdmin) {
      const freemiumStatus = await checkFreemiumStatus(userId);
      const remaining =
        freemiumStatus.artworksLimit !== -1 && freemiumStatus.artworksLimit != null
          ? freemiumStatus.artworksLimit - freemiumStatus.artworksUsed
          : Infinity;

      if (items.length > remaining) {
        securityLogger.alert('FREEMIUM_BULK_LIMIT_BLOCKED', {
          userId,
          requested: items.length,
          remaining,
        });
        return {
          success: false,
          error: `You can only upload ${Math.max(0, remaining)} more artwork(s) on your current plan. Upgrade to publish more.`,
        };
      }
    }

    // 4. Map items to DB records with sanitization
    const records = items.map((item) => ({
      creator_id: userId,
      title: sanitizeText(item.title || 'Untitled', 255),
      art_type: sanitizeText(item.artType || 'Painting', 100),
      artist_name: sanitizeText(item.artistName || 'Artist', 255),
      year: item.year ? sanitizeText(item.year, 20) : null,
      price: typeof item.price === 'number' && Number.isFinite(item.price) && item.price >= 0 ? item.price : null,
      status: item.status || 'Available',
      dimensions: item.dimensions ? sanitizeText(item.dimensions, 100) : null,
      width: item.width ? sanitizeText(item.width, 50) : null,
      height: item.height ? sanitizeText(item.height, 50) : null,
      style: item.style ? sanitizeText(item.style, 100) : null,
      collection: item.collection ? sanitizeText(item.collection, 100) : null,
      price_visibility: item.priceVisibility || 'Show Price',
      image_url: item.cardUrl,
      image_url_full: item.fullUrl,
      additional_images: item.additionalImages || [],
      additional_images_full: item.additionalImagesFull || [],
      image_width: item.imageWidth && item.imageWidth > 0 ? Math.round(item.imageWidth) : null,
      image_height: item.imageHeight && item.imageHeight > 0 ? Math.round(item.imageHeight) : null,
      aspect_ratio: item.aspectRatio && Number.isFinite(item.aspectRatio) && item.aspectRatio > 0 ? item.aspectRatio : null,
      is_published: true,
    }));

    // 5. Atomic bulk insert
    const { data, error } = await (supabase.from('artworks') as any)
      .insert(records)
      .select('id');

    if (error || !data) {
      securityLogger.alert('BULK_ARTWORK_CREATE_DB_ERROR', {
        userId,
        error: error?.message || 'Unknown DB error',
        count: items.length,
      });
      return {
        success: false,
        error: sanitizeClientError(error, 'Failed to create artworks. Please try again.'),
      };
    }

    // 6. Logging
    securityLogger.info('BULK_ARTWORK_CREATED', {
      userId,
      count: data.length,
      ids: data.map((d: any) => d.id),
    });

    // 7. Revalidate cached paths
    revalidatePath('/portfolio');
    revalidatePath('/discovery');
    revalidatePath('/admin/artworks');

    return {
      success: true,
      count: data.length,
      ids: data.map((d: any) => d.id),
    };
  } catch (err: unknown) {
    console.error('createArtworksBulkAction error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to create artworks. Please try again.'),
    };
  }
}
