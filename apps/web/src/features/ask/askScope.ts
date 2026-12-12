import { resolveAskScope } from '../workspaces/searchScope';

/**
 * The workspace a question was asked in (null: every one), kept with it so a retry, a delayed send
 * or the local fallback search where it was asked, not where the owner has moved to since. Runs
 * remember it for this tab; kept questions on this device in their own key, because the kept
 * record itself has no room for it.
 */
const KEY = 'cache-ai-kept-scope';
const runs = new Map<string, string | null>();

export const rememberRunScope = (runKey: string, scope: string | null): void => {
  runs.set(runKey, scope);
};

/** undefined: this run is unknown here (a saved turn from an earlier visit). */
export const runScope = (runKey: string): string | null | undefined => runs.get(runKey);

function readKept(): Record<string, string | null> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return raw && typeof raw === 'object' ? (raw as Record<string, string | null>) : {};
  } catch {
    return {};
  }
}

export function rememberKeptScope(keptId: string, scope: string | null): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readKept(), [keptId]: scope }));
  } catch {
    // storage full or blocked: the question is then sent in the workspace shown at that time
  }
}

export const keptScope = (keptId: string): string | null | undefined => readKept()[keptId];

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
  given: string | null | undefined,
  keptId?: string | undefined,
): Promise<string | null> {
  if (given !== undefined) return given;
  const kept = keptId ? keptScope(keptId) : undefined;
  return kept !== undefined ? kept : resolveAskScope();
}
