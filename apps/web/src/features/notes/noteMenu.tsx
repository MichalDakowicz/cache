import type { Note, NotesView } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import { TintRow } from './TintRow';
import type { NoteActions } from './useNoteActions';
import { splitNote } from './noteText';

const SEPARATOR: MenuItem = { kind: 'separator' };

interface Context {
  view: NotesView;
  actions: NoteActions;
  open: (note: Note) => void;
  remind: (note: Note) => void;
}

/** One menu for right-click and for ⋯; the tint row is the only place a tint is chosen. */
export function noteMenu(note: Note, { view, actions, open, remind }: Context): MenuItem[] {
  const head: MenuItem = { kind: 'head', text: splitNote(note.body).title || note.title || 'Note' };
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
  return [
    head,
    item('note', 'Open', 'Enter', () => open(note)),
    { kind: 'custom', node: <TintRow current={note.tint} onPick={(t) => actions.tint(note, t)} /> },
    SEPARATOR,
    item('pin', note.pinned ? 'Unpin' : 'Pin', 'P', () => actions.pin(note)),
    item('clock', 'Remind me…', undefined, () => remind(note)),
    item('doc', 'Make it a doc', undefined, () => actions.makeDoc(note)),
    item('copy', 'Copy text', 'Ctrl C', () => actions.copy(note)),
    SEPARATOR,
    view === 'archive'
      ? item('archive', 'Unarchive', 'E', () => actions.unarchive(note))
      : item('archive', 'Archive', 'E', () => actions.archive(note)),
    item('trash', 'Delete', 'Del', () => actions.trash(note), true),
  ];
}
