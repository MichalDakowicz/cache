// Pure helpers, no Deno APIs, so vitest can import them too.

/** A stored null title only counts as known for this long; a real title never expires. */
export const NULL_TITLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function isKnownRow(
  row: { title?: string | null; fetched_at?: string | null } | null | undefined,
  now = Date.now(),
): boolean {
  if (!row) return false;
  if (row.title) return true;
  const at = row.fetched_at ? Date.parse(row.fetched_at) : NaN;
  return Number.isFinite(at) && now - at < NULL_TITLE_TTL_MS;
}
