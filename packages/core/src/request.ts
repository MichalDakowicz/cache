export interface ApiResult<T> {
  data: T;
  error: { message: string; code?: string } | null;
  status?: number;
}

/** A failed request, with what the server said so callers can tell "try later" from "never". */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function check<T>(r: ApiResult<T>): T {
  if (r.error) throw new ApiError(r.error.message, r.status ?? 0, r.error.code ?? '');
  return r.data;
}

const TRY_AGAIN = new Set([401, 408, 429]);
/** Postgres serialization failure and deadlock: the transaction was aborted, not refused. */
const ABORTED = new Set(['40001', '40P01']);

/**
 * True when repeating the same request can never work: the row is gone (PGRST116), a foreign key
 * is broken (23503) or the server refused it with another 4xx. Network errors (status 0), a 401
 * (the session is refreshing), 408, 429 and 5xx are worth retrying, and so is anything unknown.
 */
export function isPermanentError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.code === 'PGRST116' || error.code === '23503') return true;
  if (ABORTED.has(error.code)) return false;
  return error.status >= 400 && error.status < 500 && !TRY_AGAIN.has(error.status);
}
