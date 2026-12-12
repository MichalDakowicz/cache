import { type Note, type NotesView, menuHead } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import { withRefusedItems } from '../sync/refusedMenu';
import { moveItem } from '../workspaces/moveItem';
import { TintRow } from './TintRow';
import type { NoteActions } from './useNoteActions';

const SEPARATOR: MenuItem = { kind: 'separator' };

interface Context {
  view: NotesView;
  actions: NoteActions;
  open: (note: Note) => void;
  remind: (note: Note) => void;
  /** The ⋯ menu: the only one with the tint row, and no Open since the note is already in view. */
  more?: boolean;
  /** The server refused this note's edit: Try again and Discard go first. */
  refused?: boolean;
}

/** Right-click (`note`) and ⋯ (`noteMore`) menus as drawn in the prototype. */
export function noteMenu(note: Note, context: Context): MenuItem[] {
  return withRefusedItems(menuOf(note, context), context.refused === true, 'notes', note.id);
}

function menuOf(note: Note, { view, actions, open, remind, more }: Context): MenuItem[] {
  const head: MenuItem = { kind: 'head', text: menuHead(note) };
  if (view === 'trash') {
    return [
      head,
      item('note', 'Open', 'Enter', () => open(note)),
      item('copy', 'Copy text', 'Ctrl C', () => actions.copy(note)),
      SEPARATOR,
      item('archive', 'Restore', undefined, () => actions.restore(note)),
      item('trash', 'Delete forever', 'Del', () => actions.deleteForever(note), true),
    ];
  }
  const pin = item('pin', note.pinned ? 'Unpin' : 'Pin', 'P', () => actions.pin(note));
  const doc = item('doc', 'Make it a doc', undefined, () => actions.makeDoc(note));
  const copy = item('copy', 'Copy text', 'Ctrl C', () => actions.copy(note));
  const keep = item(
    note.aiExcluded ? 'eye' : 'eye-off',
    note.aiExcluded ? 'Let AI read it' : 'Keep out of AI',
    undefined,
    () => actions.keepOut(note),
  );
  const move = moveItem('notes', note.id, menuHead(note), note.workspaceId);
  const clock = item('clock', 'Remind me…', 'R', () => remind(note));
  const tail = [
    SEPARATOR,
    view === 'archive'
      ? item('archive', 'Unarchive', 'E', () => actions.unarchive(note))
      : item('archive', 'Archive', 'E', () => actions.archive(note)),
    item('trash', 'Delete', 'Del', () => actions.trash(note), true),
  ];
  if (more) {
    const tints: MenuItem = {
      kind: 'custom',
      node: <TintRow current={note.tint} onPick={(t) => actions.tint(note, t)} />,
    };
    return [head, tints, SEPARATOR, pin, clock, doc, copy, keep, move, ...tail];
  }
  return [
    head,
    item('note', 'Open', 'Enter', () => open(note)),
    pin,
    copy,
    keep,
    doc,
    clock,
    move,
    ...tail,
  ];
}
