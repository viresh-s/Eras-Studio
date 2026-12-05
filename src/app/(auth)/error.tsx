'use client';

import SegmentErrorBoundary from '@/components/ui/SegmentErrorBoundary';

export default function AuthError({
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
      title="Authentication view interrupted"
      description="Please try again or return to the sign-in screen."
      homeHref="/login"
      homeLabel="Back to Sign In"
    />
  );
}
