'use server';

import { createClient } from '@/lib/supabase/server';
import { sanitizeClientError, sanitizeText } from '@/lib/security/validators';
import { revalidatePath } from 'next/cache';
import { checkFreemiumStatus, type FreemiumStatus } from '@/lib/freemium/check';
import { z } from 'zod';

const optionalSafeUrl = (maxLen: number) =>
  z.preprocess(
    (v) => {
      if (typeof v !== 'string') return v;
      const trimmed = v.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('/')) return trimmed;
      if (!/^https?:\/\//i.test(trimmed) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
        return `https://${trimmed}`;
      }
      return trimmed;
    },
    z
      .string()
      .max(maxLen, `URL must be ${maxLen} characters or less`)
      .refine(
        (val) => {
          if (!val) return true;
          if (val.startsWith('/')) return true;
          try {
            const u = new URL(val);
            return u.protocol === 'http:' || u.protocol === 'https:';
          } catch {
            return false;
          }
        },
        { message: 'Please enter a valid URL starting with http:// or https://' }
      )
      .nullable()
      .optional()
  );

const sanitizedSocialLinksSchema = z.preprocess(
  (val) => {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return undefined;
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (typeof v === 'string') {
        clean[k] = v.trim();
      } else if (v !== null && v !== undefined) {
        clean[k] = String(v);
      }
    }
    return clean;
  },
  z.record(z.string(), z.string()).nullable().optional()
);

const updateProfileSchema = z.object({
  userId: z.string().uuid('Invalid user ID'),
  full_name: z.string().min(1, 'Name is required').max(150, 'Name cannot exceed 150 characters'),
  phone_number: z.string().max(30, 'Phone number cannot exceed 30 characters').nullable().optional(),
  location_country: z.string().max(150).nullable().optional(),
  location_city: z.string().max(150).nullable().optional(),
  about_me: z.string().max(5000, 'About section cannot exceed 5000 characters').nullable().optional(),
  portfolio_url: optionalSafeUrl(500),
  social_links: sanitizedSocialLinksSchema,
  cover_image_url: optionalSafeUrl(1000),
  primary_medium: z.string().max(150).nullable().optional(),
  artist_statement: z.string().max(5000, 'Artist statement cannot exceed 5000 characters').nullable().optional(),
  art_forms: z.string().max(1000).nullable().optional(),
  awards: z.string().max(5000, 'Awards section cannot exceed 5000 characters').nullable().optional(),
  other_links: z.string().max(2000).nullable().optional(),
  artist_bio_file_url: optionalSafeUrl(1000),
  cv_file_url: optionalSafeUrl(1000),
  artist_statement_file_url: optionalSafeUrl(1000),
  short_portfolio_file_url: optionalSafeUrl(1000),
  long_portfolio_file_url: optionalSafeUrl(1000),
  top_artworks_drive_url: optionalSafeUrl(1000),
  has_project_proposals: z.string().max(500).nullable().optional(),
  latest_proposal_file_url: optionalSafeUrl(1000),
});

const uuidSchema = z.string().uuid('Invalid user ID');

export interface UpdateProfileData {
  userId: string;
  full_name: string;
  phone_number?: string | null;
  location_country?: string | null;
  location_city?: string | null;
  about_me?: string | null;
  portfolio_url?: string | null;
  social_links?: Record<string, string> | null;
  cover_image_url?: string | null;
  primary_medium?: string | null;
  artist_statement?: string | null;
  art_forms?: string | null;
  awards?: string | null;
  other_links?: string | null;
  artist_bio_file_url?: string | null;
  cv_file_url?: string | null;
  artist_statement_file_url?: string | null;
  short_portfolio_file_url?: string | null;
  long_portfolio_file_url?: string | null;
  top_artworks_drive_url?: string | null;
  has_project_proposals?: string | null;
  latest_proposal_file_url?: string | null;
}

export async function updateProfile(
  data: UpdateProfileData
): Promise<{ success: boolean; error?: string }> {
  try {
    const parsed = updateProfileSchema.safeParse(data);
    if (!parsed.success) {
      const msg = (parsed.error.issues || []).map((e) => e.message).filter(Boolean).join(', ');
      return { success: false, error: `Validation Error: ${msg || 'Invalid profile fields.'}` };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Unauthorized: Authentication required. Please sign in.' };
    }

    const { userId, ...updateData } = parsed.data;

    if (user.id !== userId) {
      return { success: false, error: 'Unauthorized: You can only edit your own profile.' };
    }

    const { checkRateLimit } = await import('@/lib/security/rateLimiter');
    const rateLimit = checkRateLimit(`profile:update:${user.id}`, {
      maxRequests: 30,
      windowSeconds: 60,
    });
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: 'Rate limit reached: Please wait before updating your profile again.',
      };
    }

    const cleanedData: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(updateData)) {
      if (v === undefined) continue;
      if (k === 'full_name' && typeof v === 'string') {
        cleanedData[k] = sanitizeText(v, 150);
      } else if (typeof v === 'string' && !k.endsWith('_url')) {
        cleanedData[k] = v.trim();
      } else {
        cleanedData[k] = v;
      }
    }

    const { error } = await supabase
      .from('profiles')
      .update(cleanedData)
      .eq('id', user.id);

    if (error) {
      return {
        success: false,
        error: sanitizeClientError(error, 'Failed to update profile. Please try again.'),
      };
    }

    revalidatePath('/profile');
    revalidatePath('/user/profile');
    revalidatePath(`/artist/${user.id}`);

    return { success: true };
  } catch (err: unknown) {
    console.error('updateProfile error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to update profile. Please try again.'),
    };
  }
}

export async function updateProfileAvatar(
  userId: string,
  avatarUrl: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const parsedUserId = uuidSchema.safeParse(userId);
    const parsedUrl = optionalSafeUrl(1000).safeParse(avatarUrl);

    if (!parsedUserId.success || !parsedUrl.success) {
      return { success: false, error: 'Validation Error: Invalid ID or image URL format.' };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || user.id !== userId) {
      return { success: false, error: 'Unauthorized: You can only update your own avatar.' };
    }

    const { error } = await supabase
      .from('profiles')
      .update({ profile_pic_url: parsedUrl.data || '' })
      .eq('id', user.id);

    if (error) {
      return {
        success: false,
        error: sanitizeClientError(error, 'Failed to update profile picture.'),
      };
    }

    revalidatePath('/profile');
    revalidatePath('/user/profile');
    revalidatePath(`/artist/${user.id}`);

    return { success: true };
  } catch (err: unknown) {
    console.error('updateProfileAvatar error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to update profile picture.'),
    };
  }
}

export async function getFreemiumStatusAction(userId: string): Promise<FreemiumStatus> {
  try {
    const parsedUserId = uuidSchema.safeParse(userId);
    if (!parsedUserId.success) {
      return {
        isLocked: false,
        reason: '',
        daysRemaining: -1,
        artworksUsed: 0,
        artworksLimit: -1,
      };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return {
        isLocked: false,
        reason: '',
        daysRemaining: -1,
        artworksUsed: 0,
        artworksLimit: -1,
      };
    }

    return await checkFreemiumStatus(user.id);
  } catch (err) {
    console.warn('getFreemiumStatusAction fallback:', err);
    return {
      isLocked: false,
      reason: '',
      daysRemaining: -1,
      artworksUsed: 0,
      artworksLimit: -1,
    };
  }
}
