'use server';

import { createClient } from '@/lib/supabase/server';
import { sanitizeClientError } from '@/lib/security/validators';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid artwork ID');

export interface SaveArtworkResult {
  success: boolean;
  error?: string;
}

export async function toggleSaveArtwork(
  artworkId: string,
  isSaved: boolean
): Promise<SaveArtworkResult> {
  try {
    if (!uuidSchema.safeParse(artworkId).success) {
      return { success: false, error: 'Invalid artwork ID.' };
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: 'Please log in to save artworks.' };
    }

    if (isSaved) {
      const { error } = await supabase
        .from('saved_artworks')
        .delete()
        .eq('artwork_id', artworkId)
        .eq('user_id', user.id);

      if (error) {
        return {
          success: false,
          error: sanitizeClientError(error, 'Could not remove saved artwork.'),
        };
      }

      try {
        const { count } = await supabase
          .from('saved_artworks')
          .select('*', { count: 'exact', head: true })
          .eq('artwork_id', artworkId);

        await (supabase as any)
          .from('artworks')
          .update({ likes_count: count ?? 0 })
          .eq('id', artworkId);
      } catch {
        // Non-blocking if column not yet added
      }
    } else {
      const { error } = await supabase
        .from('saved_artworks')
        .insert({ artwork_id: artworkId, user_id: user.id });

      if (error) {
        return {
          success: false,
          error: sanitizeClientError(error, 'Could not save artwork.'),
        };
      }

      try {
        const { count } = await supabase
          .from('saved_artworks')
          .select('*', { count: 'exact', head: true })
          .eq('artwork_id', artworkId);

        await (supabase as any)
          .from('artworks')
          .update({ likes_count: count ?? 1 })
          .eq('id', artworkId);
      } catch {
        // Non-blocking if column not yet added
      }
    }

    revalidatePath(`/artwork/${artworkId}`);
    revalidatePath('/purchases');
    revalidatePath('/portfolio');
    revalidatePath('/discovery');

    return { success: true };
  } catch (err) {
    console.error('toggleSaveArtwork error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Could not update saved artwork right now.'),
    };
  }
}
