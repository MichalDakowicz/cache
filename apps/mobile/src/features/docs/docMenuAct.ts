import type { Doc } from '@cache/core';
import type { DocMenuAction } from '../../lib/docMenu';
import { discardRow, tryAgain } from '../conflict/conflictEngine';
import { closeDoc, docBridgeFor, menus, openDoc, type Origin } from '../notes/noteNav';
import * as actions from './docActions';

/** Moves that take the doc out of the current list: an open doc closes when it is done. */
const LEAVES = new Set<DocMenuAction>(['trash', 'restore', 'deleteForever']);

/**
 * Does what a doc menu row says. An open doc's unsaved text is what Copy text uses.
 */
export function actDoc(action: DocMenuAction, doc: Doc, from: Origin | null = null): void {
  const live = docBridgeFor(doc.id);
  const body = live?.read();
  const seen: Doc = body === undefined ? doc : { ...doc, body };
  switch (action) {
    case 'open':
      return openDoc(doc.id, from);
    case 'addImage':
      return menus.set({ docImage: doc.id });
    case 'move':
      return actions.moveDocToWorkspace(doc);
    case 'keepOut':
      return actions.keepDocOut(doc);
    case 'copy':
      return actions.copyDoc(seen);
    case 'trash':
      return actions.trashDoc(doc);
    case 'restore':
      return actions.restoreDoc(doc);
    case 'deleteForever':
      return actions.deleteDocForever(doc);
    case 'tryAgain':
      return void tryAgain();
    case 'discard':
      return void discardRow('docs', doc.id);
  }
}

/** After a row of the ⋯ menu: an open doc that left the list closes. */
export function afterDocMenu(action: DocMenuAction, id: string): void {
  // Closing unmounts the editor, which flushes pending text like the note editor.
  if (LEAVES.has(action) && docBridgeFor(id)) closeDoc();
}
