import type { Doc } from '@cache/core';
import type { MobileDocsView } from './docRows';
import { withRefused } from './noteMenu';
import type { IconName } from '../ui/Icon';

export type DocMenuAction =
  | 'open'
  | 'addImage'
  | 'copy'
  | 'keepOut'
  | 'move'
  | 'trash'
  | 'restore'
  | 'deleteForever'
  | 'tryAgain'
  | 'discard';

export type DocMenuRow =
  | { kind: 'row'; action: DocMenuAction; icon: IconName; label: string; danger?: true }
  | { kind: 'sep' };

const SEP: DocMenuRow = { kind: 'sep' };
const row = (action: DocMenuAction, icon: IconName, label: string, danger?: true): DocMenuRow => ({
  kind: 'row',
  action,
  icon,
  label,
  ...(danger ? { danger } : {}),
});

/**
 * The rows of a doc's menus, mirroring the web's doc menu.
 * `sheet` is the ⋯ menu inside an open doc (no Open); `popover` is the long press on a doc card.
 * Try again and Discard sit first while the server refuses the doc's edit.
 */
export function docMenuRows(
  doc: Pick<Doc, 'aiExcluded'>,
  view: MobileDocsView,
  mode: 'sheet' | 'popover',
  refused = false,
): DocMenuRow[] {
  const rows = plainRows(doc, view, mode);
  return refused ? (withRefused(rows) as DocMenuRow[]) : rows;
}

function plainRows(
  doc: Pick<Doc, 'aiExcluded'>,
  view: MobileDocsView,
  mode: 'sheet' | 'popover',
): DocMenuRow[] {
  const copy = row('copy', 'copy', 'Copy text');
  const open = row('open', 'doc', 'Open');
  if (view === 'trash') {
    return [
      ...(mode === 'popover' ? [open] : []),
      copy,
      SEP,
      row('restore', 'archive', 'Restore'),
      row('deleteForever', 'trash', 'Delete forever', true),
    ];
  }
  const keep = doc.aiExcluded
    ? row('keepOut', 'eye', 'Let AI read it')
    : row('keepOut', 'eye-off', 'Keep out of AI');
  const move = row('move', 'workspace', 'Move to…');
  const del = row('trash', 'trash', 'Delete', true);
  const add = row('addImage', 'image', 'Add image');
  return mode === 'popover'
    ? [open, copy, keep, move, SEP, del]
    : [add, copy, keep, move, SEP, del];
}
