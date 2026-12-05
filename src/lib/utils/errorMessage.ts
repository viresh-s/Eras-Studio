/**
 * Converts any thrown Error, Server Action failure, or React #441 RSC payload
 * error into a clear, user-friendly message without exposing raw minified links
 * or internal server details.
 */
export function getReadableClientError(
  err: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  let raw = '';
  if (typeof err === 'string') {
    raw = err;
  } else if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    raw = (err as { message: string }).message;
  }

  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  // Catch Next.js / React production RSC stripped error messages (#441 / Server Components render)
  if (
    trimmed.includes('Minified React error #441') ||
    trimmed.includes('react.dev/errors/441') ||
    trimmed.includes('An error occurred in the Server Components render')
  ) {
    return fallback;
  }

  // Catch stale client deployment Server Action ID mismatches after a new Vercel/Next deploy
  if (
    trimmed.includes('Failed to find Server Action') ||
    trimmed.includes('Server Action') && trimmed.includes('was not found')
  ) {
    return 'A newer version of Eras Studio is available. Please refresh the page and try again.';
  }

  // Catch body size or network interruptions cleanly
  if (trimmed.includes('Body exceeded') || trimmed.includes('413')) {
    return 'The uploaded payload was too large. Please try smaller files or fewer items.';
  }

  if (
    trimmed === 'Failed to fetch' ||
    trimmed.includes('NetworkError') ||
    trimmed.includes('Load failed')
  ) {
    return 'Network connection interrupted. Please check your internet connection and try again.';
  }

  return trimmed;
}
