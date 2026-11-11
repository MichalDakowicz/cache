import type { RowRef, SyncEngine } from '@cache/core';
import { copyPlain } from '../../lib/clipboard';
import { toast } from '../../lib/toast';

/** Texts as one block each, a blank line between. */
export const joinTexts = (texts: readonly string[]): string => texts.join('\n\n');

/** The text of these rows as this computer shows it now. */
export async function currentTexts(engine: SyncEngine, refs: readonly RowRef[]): Promise<string[]> {
  const rows = await Promise.all(refs.map((r) => engine.row(r.table, r.id)));
  return rows.flatMap((row) => (typeof row?.body === 'string' ? [row.body] : []));
}

/** Plain copy, the way a note's Copy text does it, so words that did not save can be kept. */
export async function copyTexts(texts: readonly string[]): Promise<void> {
  if (!texts.length) return;
  if (!(await copyPlain(joinTexts(texts), 'Copied'))) toast('Allow clipboard access to copy');
}
