import { useCallback, useState } from 'react';

/**
 * Hands an error from an async handler to the nearest ErrorBoundary, which only sees errors
 * thrown while rendering. Anything unexpected must surface, not look like a network problem.
 */
export function useRethrow(): (error: unknown) => void {
  const [, setState] = useState(0);
  return useCallback((error: unknown) => {
    setState(() => {
      throw error;
    });
  }, []);
}
