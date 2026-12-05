'use client';

import { useEffect } from 'react';
import { getReadableClientError } from '@/lib/utils/errorMessage';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[GlobalError]', {
      message: error?.message,
      digest: error?.digest,
    });
  }, [error]);

  const friendlyMessage = getReadableClientError(
    error,
    'An unexpected interruption occurred. Please refresh the page to continue.'
  );

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAFAF8] text-[#141413] flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white border border-[#E8E8E3] rounded-3xl p-8 text-center shadow-sm">
          <h2 className="text-2xl font-serif italic font-bold text-[#141413]">
            Something went wrong
          </h2>
          <p className="mt-3 text-xs sm:text-sm text-[#6E6E69] leading-relaxed">
            {friendlyMessage}
          </p>
          {error?.digest && (
            <p className="mt-2 text-[11px] font-mono text-[#9E9E98]">
              Reference ID: {error.digest}
            </p>
          )}
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="px-5 py-2.5 rounded-full bg-[#141413] text-white text-xs font-semibold hover:bg-black cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-full border border-[#E8E8E3] bg-white text-xs font-semibold text-[#141413] hover:bg-[#F5F5F0] cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
