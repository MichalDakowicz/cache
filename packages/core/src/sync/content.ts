import { parseChecklist } from '../notes/checklist';
import { reminderFromBody, reminderLine } from '../notes/remind';
import { deriveNoteTitle, deriveTitle, extractTags } from '../notes/text';
import type { ContentTable, SyncTable } from './types';

export const TAG_JOIN = { notes: 'note_tags', docs: 'doc_tags' } as const;

/** Tags in the joined shape the row mappers read, derived from a body. */
export function joinedTags(table: ContentTable, body: string): Record<string, unknown> {
  return { [TAG_JOIN[table]]: extractTags(body).map((name) => ({ tags: { name } })) };
}

/**
 * Fills the columns that follow from the body the way the online API does: a create derives the
 * title and, for notes, kind and reminder; an edit refreshes the title. Explicit columns win.
 */
export function withDerived(
  table: SyncTable,
  patch: Record<string, unknown>,
  creating: boolean,
): Record<string, unknown> {
  const body = patch.body;
  if (typeof body !== 'string') return patch;
  const out = { ...patch };
  out.title ??= table === 'notes' ? deriveNoteTitle(body) : deriveTitle(body);
  if (table === 'notes' && creating) {
    out.kind ??= parseChecklist(body).length ? 'checklist' : 'text';
    // an explicit remind_at (even null: an import) is the caller's choice
    if (!('remind_at' in out)) out.remind_at = reminderFromBody(body);
  }
  return out;
}

/**
 * Re-derives the body-driven columns a patch already carries, for a body that was merged. The
 * reminder is only recomputed when its line differs from the one in `baseBody`: a relative
 * phrase ("in 2 hours") must not slide because an unrelated line was merged in.
 */
export function rederive(
  table: SyncTable,
  patch: Record<string, unknown>,
  body: string,
  keepKind: boolean,
  baseBody: string | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...patch, body };
  if ('title' in out) out.title = table === 'notes' ? deriveNoteTitle(body) : deriveTitle(body);
  if ('kind' in out && !keepKind) out.kind = parseChecklist(body).length ? 'checklist' : 'text';
  if (
    'remind_at' in out &&
    table === 'notes' &&
    reminderLine(baseBody ?? '') !== reminderLine(body)
  ) {
    out.remind_at = reminderFromBody(body);
  }
  return out;
}
