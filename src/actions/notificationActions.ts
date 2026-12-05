'use server';

import { createClient, getSupabaseAdmin } from '@/lib/supabase/server';
import { sanitizeClientError } from '@/lib/security/validators';
import { z } from 'zod';

const notificationSchema = z.object({
  userId: z.string().uuid('Invalid user ID'),
  title: z.string().min(1).max(255),
  message: z.string().min(1).max(2000),
  type: z.string().max(50),
  link: z.string().max(500).optional(),
});

export async function createNotification(
  userId: string,
  title: string,
  message: string,
  type: string,
  link?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const parsed = notificationSchema.safeParse({ userId, title, message, type, link });
    if (!parsed.success) {
      const msg = (parsed.error.issues || []).map((e) => e.message).join(', ');
      return { success: false, error: `Validation Error: ${msg}` };
    }

    const supabaseAdmin = getSupabaseAdmin();
    const supabase = supabaseAdmin || (await createClient());

    const { error } = await (supabase.from('notifications') as any).insert({
      user_id: userId,
      title,
      message,
      type,
      link,
    });

    if (error) {
      console.error('Error creating notification:', error);
      return {
        success: false,
        error: sanitizeClientError(error, 'Failed to create notification.'),
      };
    }

    console.info(`[NOTIFICATION_DISPATCHED] Recipient: ${userId} - Subject: ${title}`);
    return { success: true };
  } catch (err: unknown) {
    console.error('createNotification unexpected error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to create notification.'),
    };
  }
}
