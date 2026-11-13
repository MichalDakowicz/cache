// Pure timing helpers, no Deno APIs, so vitest can import them too.

// The public API sits behind a proxy that cuts a response at 100 s; stop well before that.
export const REQUEST_BUDGET_MS = 60_000;
// Kept free at the end of a request so the database can still record what happened.
export const DB_MARGIN_MS = 5_000;
// A row that starts with at least this much of the budget left had nearly all of it.
const FULL_ROW_MS = REQUEST_BUDGET_MS - 15_000;

export const deadlineFrom = (startedAt: number): number => startedAt + REQUEST_BUDGET_MS;

/** The epoch time by which every Ollama call must have ended. */
export const ollamaDeadline = (deadline: number): number => deadline - DB_MARGIN_MS;

/** True when a row started with nearly the whole budget left: failing to finish it is its fault. */
export const startedWithFullBudget = (msLeft: number): boolean => msLeft >= FULL_ROW_MS;

export type EmbedFailure = 'abandon' | 'down' | 'row';

// Ollama refusing this particular input.
const INPUT_REFUSED = new Set([400, 413, 422]);

/**
 * Why embedding a row failed. Out of time: give the row up. Ollama answered 2xx with nothing usable
 * or refused this input (400/413/422): a failure of the row. Anything else (no answer, timeout,
 * 5xx, 429, 404 for a missing model) says nothing about the row: Ollama is treated as down.
 * `httpStatus` is null when there was no HTTP answer.
 */
export function classifyEmbedFailure(expired: boolean, httpStatus: number | null): EmbedFailure {
  if (expired) return 'abandon';
  if (httpStatus === null) return 'down';
  return (httpStatus >= 200 && httpStatus < 300) || INPUT_REFUSED.has(httpStatus) ? 'row' : 'down';
}

// The edge router kills a worker after 400 s of wall clock; a streamed answer ends a little before.
export const STREAM_CAP_MS = 380_000;
