/** null: given up because time ran out (nothing written, no failure counted). 'failed': counted. */
export type Step = { skipped: boolean } | 'failed' | null;

/** Ollama going away is a 503 HttpError; checked by its status so this file needs no imports. */
const isGone = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { status?: unknown }).status === 503;

/**
 * Runs a catch-up over stale rows and returns how many were embedded. One row's failure never
 * ends the run; running out of time does, and so does Ollama going away once something was done.
 */
export async function sweep<R>(
  rows: R[],
  step: (row: R) => Promise<Step>,
  expired: () => boolean,
): Promise<number> {
  let embedded = 0;
  for (const row of rows) {
    if (expired()) break;
    try {
      const out = await step(row);
      if (out === null) break;
      if (out !== 'failed' && !out.skipped) embedded++;
    } catch (e) {
      if (isGone(e) && embedded > 0) break;
      throw e;
    }
  }
  return embedded;
}
