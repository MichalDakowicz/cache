import { ApiError } from '../request';

export interface Thrown {
  message?: string;
  /** supabase-js: the Response of a non-2xx answer. A failed fetch has the original error here. */
  context?: unknown;
}

/** status 0 is a request that never reached the server, like everywhere in core. */
export async function toApiError(error: Thrown): Promise<ApiError> {
  const response = error.context as { status?: unknown; json?: () => Promise<unknown> } | undefined;
  const status = typeof response?.status === 'number' ? response.status : 0;
  if (status === 0) return new ApiError(error.message ?? 'Network error', 0, '');
  let code = '';
  try {
    const body = (await response?.json?.()) as { error?: unknown } | null;
    if (typeof body?.error === 'string') code = body.error;
  } catch {
    // an answer without a JSON body still has its status
  }
  if (status === 503) code = 'ollama_unreachable';
  return new ApiError(error.message ?? `Request failed (${status})`, status, code);
}
