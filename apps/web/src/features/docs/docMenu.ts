import type { Doc, NotesView } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import type { DocActions } from './useDocActions';

const SEPARATOR: MenuItem = { kind: 'separator' };

/** What the note menu offers that a doc has too: open, copy, and the trash. */
export function docMenu(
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
  return [
    head,
    openItem,
    copy,
    SEPARATOR,
    item('trash', 'Delete', undefined, () => actions.trash(doc), true),
  ];
}
