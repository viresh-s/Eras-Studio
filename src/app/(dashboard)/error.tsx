'use client';

import SegmentErrorBoundary from '@/components/ui/SegmentErrorBoundary';

export default function DashboardError({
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
      title="Studio view unavailable"
      description="Your session or studio data could not be loaded right now. Try refreshing or returning to Discovery."
      homeHref="/discovery"
      homeLabel="Back to Discovery"
    />
  );
}
