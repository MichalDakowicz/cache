import type { Note, NotesView } from '@cache/core';
import type { IconName } from '../ui/Icon';

export type MenuAction =
  | 'open'
  | 'pin'
  | 'tag'
  | 'move'
  | 'keepOut'
  | 'copy'
  | 'doc'
  | 'archive'
  | 'unarchive'
  | 'trash'
  | 'restore'
  | 'deleteForever'
  | 'tryAgain'
  | 'discard';

export type MenuRow<A extends string = MenuAction> =
  { kind: 'row'; action: A; icon: IconName; label: string; danger?: true } | { kind: 'sep' };

const SEP: MenuRow<never> = { kind: 'sep' };
const row = <A extends string>(
  action: A,
  icon: IconName,
  label: string,
  danger?: true,
): MenuRow<A> => ({
  kind: 'row',
  action,
  icon,
  label,
  ...(danger ? { danger } : {}),
});

/** Try again and Discard sit first in the menu of an item whose edit the server refused. */
export function withRefused<A extends string>(
  rows: MenuRow<A>[],
): MenuRow<A | 'tryAgain' | 'discard'>[] {
  const refused = [
    row('tryAgain', 'refresh', 'Try again'),
    row('discard', 'trash', 'Discard', true),
  ];
  return rows[0]?.kind === 'sep' ? [SEP, ...refused, ...rows] : [...refused, SEP, ...rows];
}

/**
 * The rows of a note's menus as the boards draw them. `sheet` is the ⋯ menu inside an open note
 * (the tint row sits above these and there is no Open); `popover` is the long press on a card.
 */
export function noteMenuRows(
  note: Pick<Note, 'pinned' | 'aiExcluded'>,
  view: NotesView,
  mode: 'sheet' | 'popover',
  refused = false,
): MenuRow[] {
  const rows = plainRows(note, view, mode);
  return refused ? withRefused(rows) : rows;
}

function plainRows(
  note: Pick<Note, 'pinned' | 'aiExcluded'>,
  view: NotesView,
  mode: 'sheet' | 'popover',
): MenuRow[] {
  const open = row('open', 'note', 'Open');
  const copy = row('copy', 'copy', 'Copy text');
  if (view === 'trash') {
    return [
      ...(mode === 'popover' ? [open] : []),
      copy,
      SEP,
      row('restore', 'archive', 'Restore'),
      row('deleteForever', 'trash', 'Delete forever', true),
    ];
  }
  const pin = row('pin', 'pin', note.pinned ? 'Unpin' : 'Pin');
  const tag = row('tag', 'tag', 'Add tag…');
  const keep = note.aiExcluded
    ? row('keepOut', 'eye', 'Let AI read it')
    : row('keepOut', 'eye-off', 'Keep out of AI');
  const move = row('move', 'workspace', 'Move to…');
  const doc = row('doc', 'doc', 'Make it a doc');
  const tail = [
    SEP,
    view === 'archive'
      ? row('unarchive', 'archive', 'Unarchive')
      : row('archive', 'archive', 'Archive'),
    row('trash', 'trash', 'Delete', true),
  ];
  return mode === 'sheet'
    ? [SEP, pin, tag, move, keep, copy, doc, ...tail]
    : [open, pin, copy, keep, doc, tag, move, ...tail];
}
