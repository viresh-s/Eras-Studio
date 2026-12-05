'use client';

import { useState, useTransition } from 'react';
import { toggleSaveArtwork } from '@/actions/saveArtworkActions';
import { useRouter } from 'next/navigation';
import { getReadableClientError } from '@/lib/utils/errorMessage';

interface SaveArtworkButtonProps {
  artworkId: string;
  initialIsSaved: boolean;
  userId?: string;
}

export default function SaveArtworkButton({ artworkId, initialIsSaved, userId }: SaveArtworkButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [isSaved, setIsSaved] = useState(initialIsSaved);
  const [saveError, setSaveError] = useState<string | null>(null);
  const router = useRouter();

  const handleToggle = () => {
    if (!userId) {
      router.push('/login');
      return;
    }

    setSaveError(null);
    const previousSaved = isSaved;
    const newIsSaved = !previousSaved;
    setIsSaved(newIsSaved);

    startTransition(async () => {
      try {
        const res = await toggleSaveArtwork(artworkId, previousSaved);
        if (!res?.success) {
          setIsSaved(previousSaved);
          setSaveError(res?.error || 'Could not update saved artwork right now.');
        }
      } catch (error) {
        console.error('Failed to toggle save state', error);
        setIsSaved(previousSaved);
        setSaveError(getReadableClientError(error, 'Could not update saved artwork right now.'));
      }
    });
  };

  return (
    <>
      <button
        onClick={handleToggle}
        disabled={isPending}
        className={`px-5 py-2.5 rounded-full text-xs font-medium transition-colors shadow-2xs flex items-center gap-2 cursor-pointer ${
          isSaved
            ? 'bg-[#141413] text-white hover:bg-black'
            : 'btn-gradient-border-hover'
        }`}
        style={{ fontFamily: "var(--font-poppins), 'Poppins', sans-serif" }}
      >
        <span>{isSaved ? 'Saved' : 'Save Artwork'}</span>
      </button>

      {saveError && (
        <div
          role="alert"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 shadow-lg"
        >
          <span>{saveError}</span>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="rounded-md px-1 font-semibold hover:bg-red-100 cursor-pointer"
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}
