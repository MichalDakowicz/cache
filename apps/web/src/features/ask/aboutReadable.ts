import type { AskAbout } from '@cache/core';
import { readRow } from '../sync/writes';

/**
 * The context a question may still carry. A chat about a doc or note by id goes on as plain
 * questions once that item is kept out of AI, since the server refuses to read it.
 */
export async function readableAbout(about: AskAbout | undefined): Promise<AskAbout | undefined> {
  if (!about || !('id' in about)) return about;
  const row = await readRow(about.kind === 'note' ? 'notes' : 'docs', about.id).catch(() => null);
  return row?.ai_excluded === true ? undefined : about;
}
