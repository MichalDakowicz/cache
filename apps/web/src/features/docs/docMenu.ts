import type { Doc, NotesView } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import { withRefusedItems } from '../sync/refusedMenu';
import { moveItem } from '../workspaces/moveItem';
import type { DocActions } from './useDocActions';

const SEPARATOR: MenuItem = { kind: 'separator' };

/**
 * What the note menu offers that a doc has too: open, copy, and the trash; with Try again and
 * Discard first while the server refuses the doc's edit.
 */
export function docMenu(
  doc: Doc,
  view: NotesView,
  actions: DocActions,
  open: (doc: Doc) => void,
  refused = false,
): MenuItem[] {
  return withRefusedItems(menuOf(doc, view, actions, open), refused, 'docs', doc.id);
}

function menuOf(
  doc: Doc,
  view: NotesView,
  actions: DocActions,
  open: (doc: Doc) => void,
): MenuItem[] {
  const head: MenuItem = { kind: 'head', text: doc.title || 'Doc' };
  const openItem = item('doc', 'Open', 'Enter', () => open(doc));
  const copy = item('copy', 'Copy text', 'Ctrl C', () => actions.copy(doc));
  if (view === 'trash') {
    return [
      head,
      openItem,
      copy,
      SEPARATOR,
      item('archive', 'Restore', undefined, () => actions.restore(doc)),
      item('trash', 'Delete forever', undefined, () => actions.deleteForever(doc), true),
    ];
  }
  const keep = item(
    doc.aiExcluded ? 'eye' : 'eye-off',
    doc.aiExcluded ? 'Let AI read it' : 'Keep out of AI',
    undefined,
    () => actions.keepOut(doc),
  );
  return [
    head,
    openItem,
    copy,
    keep,
    moveItem('docs', doc.id, doc.title || 'Doc', doc.workspaceId),
    SEPARATOR,
    item('trash', 'Delete', undefined, () => actions.trash(doc), true),
  ];
}
