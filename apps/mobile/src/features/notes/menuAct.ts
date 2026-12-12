import type { Note } from '@cache/core';
import { discardRow, tryAgain } from '../conflict/conflictEngine';
import type { MenuAction } from '../../lib/noteMenu';
import * as actions from './noteActions';
import { workspaceSheets } from '../workspaces/workspaceSheets';
import { bridgeFor, closeNote, menus, openNote, type Origin } from './noteNav';

/** Moves that take the note out of the notes: an open note closes when it is done. */
const LEAVES = new Set<MenuAction>([
  'archive',
  'unarchive',
  'trash',
  'restore',
  'deleteForever',
  'doc',
]);

/**
 * Does what a menu row says. An open note's unsaved text is what copy and "Make it a doc" use,
 * and is saved before the note moves. `row` is the menu row that was taken: Add tag… grows from it.
 */
export function act(
  action: MenuAction,
  note: Note,
  from: Origin | null,
  row: Origin | null = null,
): void {
  const live = bridgeFor(note.id);
  const body = live?.read();
  const seen: Note = body === undefined ? note : { ...note, body };
  switch (action) {
    case 'open':
      return openNote(note.id, from);
    case 'tag':
      return menus.set({ tag: { id: note.id, from: row } });
    case 'move':
      return workspaceSheets.set({ move: note.id });
    case 'pin':
      return actions.pin(note);
    case 'keepOut':
      return actions.keepOut(note);
    case 'copy':
      return actions.copy(seen);
    case 'doc':
      return actions.makeItADoc(note, body);
    case 'archive':
      return actions.archive(note);
    case 'unarchive':
      return actions.unarchive(note);
    case 'trash':
      return actions.trash(note);
    case 'restore':
      return actions.restore(note);
    case 'deleteForever':
      return actions.deleteForever(note);
    case 'tryAgain':
      return void tryAgain();
    case 'discard':
      return void discardRow('notes', note.id);
  }
}

/** After a row of the ⋯ menu: an open note that left the notes closes. */
export function afterMenu(action: MenuAction, id: string): void {
  if (LEAVES.has(action) && bridgeFor(id)) closeNote();
}
