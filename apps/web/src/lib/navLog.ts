import { LIST_HASH, openTarget, parseRoute, type OpenTarget } from './route';

/**
 * The app's own copy of the browser history: every hash visited in this tab, and where we
 * stand in it. Browsers do not say whether Back or Forward has anywhere to go; this does.
 */
export interface NavLog {
  stack: string[];
  i: number;
}

export const startLog = (hash: string): NavLog => ({ stack: [hash], i: 0 });

export const current = (log: NavLog): string => log.stack[log.i] ?? LIST_HASH;

/** Going somewhere new drops whatever lay ahead, like the browser does. */
export function pushed(log: NavLog, hash: string): NavLog {
  return { stack: [...log.stack.slice(0, log.i + 1), hash], i: log.i + 1 };
}

export function replaced(log: NavLog, hash: string): NavLog {
  const stack = [...log.stack];
  stack[log.i] = hash;
  return { stack, i: log.i };
}

export const canBack = (log: NavLog): boolean => log.i > 0;
export const canForward = (log: NavLog): boolean => log.i < log.stack.length - 1;

/** The log as stored, if it still matches the page it belongs to. */
export function restoredLog(raw: unknown, index: unknown, hash: string): NavLog | null {
  const log = raw as Partial<NavLog> | null;
  if (!log || !Array.isArray(log.stack) || typeof index !== 'number') return null;
  const stack = log.stack.filter((h): h is string => typeof h === 'string');
  return stack.length === log.stack.length && stack[index] === hash ? { stack, i: index } : null;
}

const targetOf = (hash: string): OpenTarget | null => openTarget(parseRoute(hash));

/**
 * Closing an open note or doc: step back when that lands on the list (or, for a note, on the
 * doc it was opened over), otherwise swap the entry for the list so the history does not grow.
 * Nothing to do when what is showing is not that kind of thing.
 */
export function closeStep(log: NavLog, kind: OpenTarget['kind']): 'back' | 'replace' | null {
  if (targetOf(current(log))?.kind !== kind) return null;
  const before = log.i > 0 ? log.stack[log.i - 1] : undefined;
  if (before === undefined) return 'replace';
  const lands = before === LIST_HASH || (kind === 'note' && targetOf(before)?.kind === 'doc');
  return lands ? 'back' : 'replace';
}
