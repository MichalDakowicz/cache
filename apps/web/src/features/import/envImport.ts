import { fileNameFor, projectNameFor } from '../envs/envText';
import { readEnvText } from '../envs/envMergeActions';
import { holdImport } from '../envs/envUndoStore';

type FileLike = Pick<File, 'name' | 'size' | 'text'>;

/** `.env`, `.env.production`, `matro.env`: a dotenv file by its name. */
export function isEnvFile(name: string): boolean {
  const base = fileNameFor(name);
  return /^\.env(\.|$)/i.test(base) || /\.env$/i.test(base);
}

/**
 * Keeps a picked .env until the envs page has a project name for it (the file's base name, to be
 * confirmed there). 'unreadable' when it is too big or has no keys; nothing is kept then.
 */
export async function holdEnvFile(file: FileLike): Promise<'held' | 'unreadable'> {
  const text = await readEnvText(file);
  if (text === null) return 'unreadable';
  holdImport(projectNameFor(file.name), text);
  return 'held';
}
