import { isAuthApiError } from '@supabase/supabase-js';

/**
 * Why a stored session could not be restored. `refused`: the auth server answered and says this
 * session will never work (refresh token or session not found, a 4xx). `unreachable`: no answer
 * or a server fault, so the session may still be good and nothing about it may be thrown away.
 */
export function classifyRestoreError(error: unknown): 'refused' | 'unreachable' {
  if (!isAuthApiError(error)) return 'unreachable';
  const { status } = error;
  // 408 and 429 ask to try again later; they say nothing about the session
  return status >= 400 && status < 500 && status !== 408 && status !== 429
    ? 'refused'
    : 'unreachable';
}
