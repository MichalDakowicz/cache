import {
  detectAndParse,
  importLogins,
  listVaultItems,
  markDuplicates,
  type CheckedLogin,
  type ImportResult,
  type SecretSession,
} from '@cache/core';

/** Passwords exports are small; anything bigger is not one, and is refused before it is read. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

type FileLike = Pick<File, 'name' | 'size' | 'text'>;

export type ReadOutcome =
  | { kind: 'rows'; rows: CheckedLogin[] }
  | { kind: 'unreadable' }
  /** the server could not be asked about what is already there */
  | { kind: 'offline' }
  /** the session changed while reading: whatever was read is dropped */
  | { kind: 'stale' };

/**
 * Reads a file into the preview. `isLive` is asked after every wait, so a lock in the middle
 * never leaves parsed passwords with the caller.
 */
export async function readImportFile(
  file: FileLike,
  session: SecretSession,
  isLive: () => boolean,
  list: typeof listVaultItems = listVaultItems,
): Promise<ReadOutcome> {
  if (file.size > MAX_IMPORT_BYTES) return { kind: 'unreadable' };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return isLive() ? { kind: 'unreadable' } : { kind: 'stale' };
  }
  if (!isLive()) return { kind: 'stale' };
  let parsed;
  try {
    parsed = detectAndParse(file.name, text);
  } catch {
    return { kind: 'unreadable' };
  }
  if (!parsed.logins.length) return { kind: 'unreadable' };
  try {
    const known = await list(session);
    if (!isLive()) return { kind: 'stale' };
    return { kind: 'rows', rows: markDuplicates(parsed.logins, known) };
  } catch {
    return isLive() ? { kind: 'offline' } : { kind: 'stale' };
  }
}

/** Creates what is new in the preview while the session stays live; null when it was not live to begin with. */
export async function runImport(
  session: SecretSession,
  rows: CheckedLogin[],
  isLive: () => boolean,
  importer: typeof importLogins = importLogins,
): Promise<(ImportResult & { fresh: number }) | null> {
  if (!isLive()) return null;
  const fresh = rows.filter((r) => !r.duplicate).map((r) => r.login);
  return { ...(await importer(session, fresh, isLive)), fresh: fresh.length };
}
