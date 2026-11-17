import type { Base } from '@cache/core';

/** A base no row ever has: a draft typed on an unknown version is judged against it, so it clashes. */
export const UNKNOWN_BASE: Base = { updatedAt: '1970-01-01T00:00:00.000Z', body: '' };

export type DraftStart =
  { kind: 'stored' } | { kind: 'restore'; body: string; base: Base; matches: boolean };

/**
 * What an open note starts from. A draft that differs from the stored text is put back and sent
 * again, typed on the version it was written on: when that is the version stored now it simply
 * saves (`matches`), otherwise the engine merges it or parks it as "Edited in two places". A draft
 * that never learned its version is judged against an unknown one, so it is never silently saved
 * over what is stored: the engine parks it for the owner to resolve.
 */
export function draftStart(
  draft: { body: string; base: Base | null } | null,
  stored: { body: string; base: Base | null },
): DraftStart {
  if (!draft || draft.body === stored.body) return { kind: 'stored' };
  const matches = draft.base !== null && draft.base.updatedAt === stored.base?.updatedAt;
  return { kind: 'restore', body: draft.body, base: draft.base ?? UNKNOWN_BASE, matches };
}
