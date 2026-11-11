import type { SecretSession } from '@cache/core';
import { readEnvText } from '../envs/envMergeActions';
import { fileNameFor, projectNameFor } from '../envs/envText';
import { clearImport, holdImport } from '../envs/envUndoStore';
import { secretsSession } from '../lock/secretsSession';

type FileLike = Pick<File, 'name' | 'size' | 'text'>;

/** `.env`, `.env.production`, `matro.env`: a dotenv file by its name. */
export function isEnvFile(name: string): boolean {
  const base = fileNameFor(name);
  return /^\.env(\.|$)/i.test(base) || /\.env$/i.test(base);
}

/**
 * Keeps a picked .env until the envs page has a project name for it (a guess from the file name,
 * to be confirmed there; the file keeps its own name). 'unreadable' when it is too big, binary or
 * has no keys; 'locked' when secrets closed while it was being read. Nothing is kept for either.
 */
export async function holdEnvFile(
  file: FileLike,
  session: SecretSession | null = secretsSession(),
): Promise<'held' | 'unreadable' | 'locked'> {
  if (!session || secretsSession() !== session) return 'locked';
  const text = await readEnvText(file);
  // the lock may have landed while the file was being read: nothing is held after it
  if (secretsSession() !== session) {
    clearImport();
    return 'locked';
  }
  if (text === null) return 'unreadable';
  holdImport(projectNameFor(file.name), fileNameFor(file.name), text);
  return 'held';
}
