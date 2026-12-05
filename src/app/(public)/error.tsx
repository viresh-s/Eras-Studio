'use client';

import SegmentErrorBoundary from '@/components/ui/SegmentErrorBoundary';

export default function PublicError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SegmentErrorBoundary
      error={error}
      reset={reset}
      title="Page temporarily unavailable"
      description="We could not complete loading this page. Please try again."
      homeHref="/"
      homeLabel="Return Home"
    />
  );
}
