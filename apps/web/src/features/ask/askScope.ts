import type { Place } from '@cache/core';
import { resolveAskScope } from '../workspaces/searchScope';

/**
 * The place a question was asked in (workspace null: every one; a folder: only it), kept with it so
 * a retry, a delayed send or the local fallback search where it was asked, not where the owner has
 * moved to since. Runs
 * remember it for this tab; kept questions on this device in their own key, because the kept
 * record itself has no room for it.
 */
const KEY = 'cache-ai-kept-scope';
const runs = new Map<string, Place>();

export const rememberRunScope = (runKey: string, scope: Place): void => {
  runs.set(runKey, scope);
};

/** undefined: this run is unknown here (a saved turn from an earlier visit). */
export const runScope = (runKey: string): Place | undefined => runs.get(runKey);

/** A scope kept before folders was just a workspace id (or null for every one). */
const placeOf = (raw: unknown): Place | undefined => {
  if (raw === null || typeof raw === 'string') return { workspace: raw, folder: null };
  if (!raw || typeof raw !== 'object') return undefined;
  const { workspace, folder } = raw as Record<string, unknown>;
  return {
    workspace: typeof workspace === 'string' ? workspace : null,
    folder: typeof folder === 'string' ? folder : null,
  };
};

function readKept(): Record<string, Place> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (!raw || typeof raw !== 'object') return {};
    const kept: Record<string, Place> = {};
    for (const [id, value] of Object.entries(raw)) {
      const place = placeOf(value);
      if (place) kept[id] = place;
    }
    return kept;
  } catch {
    return {};
  }
}

export function rememberKeptScope(keptId: string, scope: Place): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readKept(), [keptId]: scope }));
  } catch {
    // storage full or blocked: the question is then sent in the workspace shown at that time
  }
}

export const keptScope = (keptId: string): Place | undefined => readKept()[keptId];

export function forgetKeptScope(keptId: string): void {
  const all = readKept();
  if (!(keptId in all)) return;
  delete all[keptId];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // nothing to free
  }
}

/** A question's scope: the one it carries (a kept question's own), else the one in force now. */
export async function scopeFor(
  given: Place | undefined,
  keptId?: string | undefined,
): Promise<Place> {
  if (given !== undefined) return given;
  const kept = keptId ? keptScope(keptId) : undefined;
  return kept !== undefined ? kept : resolveAskScope();
}
