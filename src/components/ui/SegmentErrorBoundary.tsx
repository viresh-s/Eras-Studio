'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw, AlertCircle, ArrowLeft } from 'lucide-react';
import { getReadableClientError } from '@/lib/utils/errorMessage';

interface SegmentErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
  description?: string;
  homeHref?: string;
  homeLabel?: string;
}

export default function SegmentErrorBoundary({
  error,
  reset,
  title = 'Unable to load this view',
  description = 'We encountered an unexpected interruption while preparing this page.',
  homeHref = '/discovery',
  homeLabel = 'Back to Discovery',
}: SegmentErrorBoundaryProps) {
  useEffect(() => {
    console.error('[SegmentErrorBoundary]', {
      message: error?.message,
      digest: error?.digest,
    });
  }, [error]);

  const friendlyMessage = getReadableClientError(
    error,
    'A temporary server issue occurred while loading this content. Please try again or refresh the page.'
  );

  return (
    <div
      className="min-h-[55vh] flex flex-col items-center justify-center text-center px-4 py-14 animate-in fade-in duration-200"
      style={{ fontFamily: "var(--font-poppins), 'Poppins', sans-serif" }}
    >
      <div className="p-7 sm:p-10 rounded-3xl border border-[#E8E8E3] bg-white shadow-[0_8px_30px_rgba(20,20,19,0.04)] max-w-md w-full flex flex-col items-center">
        <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600 mb-5">
          <AlertCircle size={22} />
        </div>

        <h2
          className="text-2xl sm:text-3xl font-bold text-[#141413] tracking-tight"
          style={{
            fontFamily: "'Century Schoolbook', Century, 'TeX Gyre Schola', Georgia, serif",
            fontStyle: 'italic',
          }}
        >
          {title}
        </h2>

        <p className="mt-2.5 text-xs sm:text-sm text-[#6E6E69] leading-relaxed">
          {description}
        </p>

        <div className="mt-4 w-full rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 text-left">
          {friendlyMessage}
          {error?.digest && (
            <span className="block mt-1.5 text-[10px] text-red-500/90 font-mono">
              Reference ID: {error.digest}
            </span>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 w-full">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#141413] hover:bg-black text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw size={13} />
            <span>Try Again</span>
          </button>

          <Link
            href={homeHref}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-[#E8E8E3] bg-white text-xs font-semibold text-[#6E6E69] hover:text-[#141413] hover:border-[#141413] transition-colors"
          >
            <ArrowLeft size={13} />
            <span>{homeLabel}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
