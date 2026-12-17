import { docIdOfToken } from '../../lib/draftKeys';
import { newDocDraftTokens } from '../sync/drafts';
import { readRow } from '../sync/writes';

const waiting = new Map<string, () => void>();

/** Runs `then` once the new doc `id` is stored: the pictures it came with need a stored parent. */
export const onDocMade = (id: string, then: () => void): void => void waiting.set(id, then);

export function docMade(id: string): void {
  const then = waiting.get(id);
  waiting.delete(id);
  then?.();
}

/** Whether the doc `id` is stored; null while it is only a new-doc draft that may still become one. */
export async function docStored(id: string): Promise<boolean | null> {
  if (await readRow('docs', id)) return true;
  return newDocDraftTokens().some((token) => docIdOfToken(token) === id) ? null : false;
}
