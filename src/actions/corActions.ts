'use server';

import { requirePro } from '@/lib/security/authGuard';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { SafeIdSchema, sanitizeText, sanitizeClientError } from '@/lib/security/validators';
import { securityLogger } from '@/lib/security/logger';
import { CorService } from '@/lib/services/corService';
import { revalidatePath } from 'next/cache';
import { ArtistIntakeQuestionnaire } from '@/types/cor';

function getCorActionErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    const msg = err.message.trim();
    if (
      msg.includes('reserved') ||
      msg.includes('Please select') ||
      msg.includes('required') ||
      msg.includes('Pro tier') ||
      msg.includes('not authenticated') ||
      msg.includes('Account suspended')
    ) {
      return msg;
    }
  }
  return sanitizeClientError(err, fallback);
}

/**
 * Saves complete or partial Artist Intake Questionnaire (Sections A - P)
 */
export async function saveArtistIntakeAction(
  intake: Partial<ArtistIntakeQuestionnaire>
): Promise<{ success: boolean; completeness?: number; error?: string }> {
  try {
    const { user, supabase } = await requirePro();

    const rateLimit = checkRateLimit(`cor-save-intake:${user.id}`, {
      maxRequests: 60,
      windowSeconds: 900,
    });
    if (!rateLimit.allowed) {
      return { success: false, error: 'Too many requests. Please wait a moment before saving.' };
    }

    const service = new CorService(supabase);
    const result = await service.saveIntakeData(user.id, intake);
    revalidatePath('/cor');
    revalidatePath('/cor/profile');
    return result;
  } catch (err) {
    console.error('saveArtistIntakeAction error:', err);
    return {
      success: false,
      error: getCorActionErrorMessage(err, 'Failed to save draft progress.'),
    };
  }
}

/**
 * Submits the complete Career Profile and creates pending COR membership request
 */
export async function submitCorProfileFinalAction() {
  try {
    const { user, supabase } = await requirePro();

    const rateLimit = checkRateLimit(`cor-submit-profile:${user.id}`, {
      maxRequests: 5,
      windowSeconds: 3600,
    });
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: 'Submission rate limit reached. Please wait before re-submitting.',
      };
    }

    const service = new CorService(supabase);
    const full = await service.getFullProfile(user.id);

    if (!full.personal.full_name?.trim() || !full.personal.email?.trim()) {
      return {
        success: false,
        error: 'Full Name and Email are required before submitting your profile.',
      };
    }

    const profile = await service.submitCareerProfile(user.id);
    await service.submitCorRequest(user.id);

    securityLogger.info('COR Career Profile submitted', { userId: user.id });

    revalidatePath('/cor');
    revalidatePath('/cor/profile');
    return { success: true, profile };
  } catch (err) {
    console.error('submitCorProfileFinalAction error:', err);
    return {
      success: false,
      error: getCorActionErrorMessage(err, 'Failed to submit profile. Please try again.'),
    };
  }
}

/**
 * Books a career consultation slot
 */
export async function bookCorConsultationAction(slotTime: string, purpose: string, notes?: string) {
  try {
    const { user, supabase } = await requirePro();

    if (!slotTime || !slotTime.trim()) {
      return { success: false, error: 'Please select a valid consultation slot.' };
    }

    const rateLimit = checkRateLimit(`cor-consultation:${user.id}`, {
      maxRequests: 5,
      windowSeconds: 1800,
    });
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: 'Consultation booking limit reached. Please wait before scheduling another.',
      };
    }

    const sanitizedPurpose = sanitizeText(purpose || 'Portfolio review & career direction', 200);
    const sanitizedNotes = notes ? sanitizeText(notes, 2000) : undefined;

    const service = new CorService(supabase);
    const res = await service.bookConsultation(user.id, slotTime, sanitizedPurpose, sanitizedNotes);

    revalidatePath('/cor');
    revalidatePath('/cor/consultations');
    return res;
  } catch (err) {
    console.error('bookCorConsultationAction error:', err);
    return {
      success: false,
      error: getCorActionErrorMessage(err, 'Failed to book consultation.'),
    };
  }
}

/**
 * Cancels a consultation booking
 */
export async function cancelCorConsultationAction(consultationId: string) {
  try {
    const { user, supabase } = await requirePro();
    const parsedId = SafeIdSchema.safeParse(consultationId);
    if (!parsedId.success) {
      return { success: false, error: 'Invalid consultation ID.' };
    }

    const service = new CorService(supabase);
    const res = await service.cancelConsultation(user.id, parsedId.data);

    revalidatePath('/cor');
    revalidatePath('/cor/consultations');
    return res;
  } catch (err) {
    console.error('cancelCorConsultationAction error:', err);
    return {
      success: false,
      error: getCorActionErrorMessage(err, 'Failed to cancel consultation.'),
    };
  }
}
