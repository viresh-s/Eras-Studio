'use server';

import { requireAuth } from '@/lib/security/authGuard';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { SafeIdSchema, ReportReasonSchema, sanitizeText, sanitizeClientError } from '@/lib/security/validators';
import { securityLogger } from '@/lib/security/logger';
import { revalidatePath } from 'next/cache';

export interface SubmitReportInput {
  artworkId: string;
  reporterUserId?: string; // Optional client-passed param, ignored in favor of authenticated session
  artworkOwnerId?: string | null;
  reason: string;
  details?: string | null;
}

export interface SubmitReportResult {
  success: boolean;
  message: string;
  reportId?: string;
}

export async function submitArtworkReport(
  input: SubmitReportInput
): Promise<SubmitReportResult> {
  try {
    // 1. Strict Server-Side Authentication
    const { user, supabase } = await requireAuth({ requireActive: true });

    // 2. Rate limit moderation reports: max 5 reports per 15 minutes per user
    const rateLimit = checkRateLimit(`report-submit:${user.id}`, {
      maxRequests: 5,
      windowSeconds: 900,
    });
    if (!rateLimit.allowed) {
      return {
        success: false,
        message: 'Report submission limit reached. Please wait before submitting another report.',
      };
    }

    // 3. Validate Inputs safely
    const parsedArtworkId = SafeIdSchema.safeParse(input?.artworkId);
    if (!parsedArtworkId.success) {
      return { success: false, message: 'Invalid artwork reference.' };
    }

    const parsedReason = ReportReasonSchema.safeParse(input?.reason);
    if (!parsedReason.success) {
      return { success: false, message: 'Please select a valid report reason.' };
    }

    const validArtworkId = parsedArtworkId.data;
    const validReason = parsedReason.data;
    const sanitizedDetails = input.details ? sanitizeText(input.details, 2000) : null;

    // Verify artwork and retrieve authoritative owner
    const { data: artwork } = await supabase
      .from('artworks')
      .select('id, creator_id')
      .eq('id', validArtworkId)
      .maybeSingle();

    if (!artwork) {
      return {
        success: false,
        message: 'The reported artwork could not be found.',
      };
    }

    // 4. Insert report with server-enforced reporter identity
    const { data, error } = await supabase
      .from('reports')
      .insert({
        artwork_id: validArtworkId,
        reporter_user_id: user.id,
        artwork_owner_id: artwork.creator_id || null,
        reason: validReason,
        details: sanitizedDetails,
        status: 'pending',
      })
      .select('id')
      .single();

    if (error) {
      securityLogger.error('Moderation report submission failed', {
        userId: user.id,
        artworkId: validArtworkId,
        error: error.message,
      });
      return {
        success: false,
        message: sanitizeClientError(error, 'Failed to submit moderation report.'),
      };
    }

    securityLogger.info('Artwork moderation report submitted', {
      userId: user.id,
      artworkId: validArtworkId,
      reason: validReason,
    });

    revalidatePath(`/artwork/${validArtworkId}`);
    return {
      success: true,
      message: 'Report Submitted: Thank you for helping keep our community safe.',
      reportId: data?.id,
    };
  } catch (err) {
    console.error('submitArtworkReport error:', err);
    return {
      success: false,
      message: sanitizeClientError(err, 'Failed to submit moderation report.'),
    };
  }
}

export interface SubmitUserReportInput {
  reportedUserId: string;
  reason: string;
  details?: string | null;
}

export async function submitUserReport(
  input: SubmitUserReportInput
): Promise<SubmitReportResult> {
  try {
    const { user, supabase } = await requireAuth({ requireActive: true });

    const rateLimit = checkRateLimit(`report-user:${user.id}`, {
      maxRequests: 5,
      windowSeconds: 900,
    });
    if (!rateLimit.allowed) {
      return {
        success: false,
        message: 'Report submission limit reached. Please wait before submitting another report.',
      };
    }

    const parsedReportedUserId = SafeIdSchema.safeParse(input?.reportedUserId);
    if (!parsedReportedUserId.success) {
      return { success: false, message: 'Invalid user reference.' };
    }

    const parsedReason = ReportReasonSchema.safeParse(input?.reason);
    if (!parsedReason.success) {
      return { success: false, message: 'Please select a valid report reason.' };
    }

    const validReportedUserId = parsedReportedUserId.data;
    const validReason = parsedReason.data;
    const sanitizedDetails = input.details ? sanitizeText(input.details, 2000) : null;

    const { data, error } = await supabase
      .from('reports')
      .insert({
        reported_user_id: validReportedUserId,
        reporter_user_id: user.id,
        reason: validReason,
        details: sanitizedDetails,
        status: 'pending',
      })
      .select('id')
      .single();

    if (error) {
      securityLogger.error('User moderation report submission failed', {
        userId: user.id,
        reportedUserId: validReportedUserId,
        error: error.message,
      });
      return {
        success: false,
        message: sanitizeClientError(error, 'Failed to submit moderation report.'),
      };
    }

    securityLogger.info('User moderation report submitted', {
      userId: user.id,
      reportedUserId: validReportedUserId,
      reason: validReason,
    });

    return {
      success: true,
      message: 'User Report Submitted: Thank you for keeping our community safe.',
      reportId: data?.id,
    };
  } catch (err) {
    console.error('submitUserReport error:', err);
    return {
      success: false,
      message: sanitizeClientError(err, 'Failed to submit moderation report.'),
    };
  }
}
