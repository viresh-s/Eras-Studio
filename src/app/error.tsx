'use client';

import SegmentErrorBoundary from '@/components/ui/SegmentErrorBoundary';

export default function RootError({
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
      homeHref="/"
      homeLabel="Return Home"
    />
  );
}
