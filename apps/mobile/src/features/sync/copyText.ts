import type { RowRef, SyncEngine } from '@cache/core';
import { copyToClipboard } from '../../native/clipboard';
import { toast } from '../../ui/Toast';

/** The words of rows as they are now, one block each with a blank line between, put on the clipboard. */
export async function copyRows(engine: SyncEngine, refs: readonly RowRef[]): Promise<void> {
  const rows = await Promise.all(refs.map((r) => engine.row(r.table, r.id)));
  const texts = rows.flatMap((row) => (typeof row?.body === 'string' ? [row.body] : []));
  if (texts.length && (await copyToClipboard(texts.join('\n\n')))) toast('Copied');
}
