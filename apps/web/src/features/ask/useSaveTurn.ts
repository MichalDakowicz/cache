import { useState } from 'react';
import { loadSaveChoice, storeSaveChoice, type SaveChoice, type Turn } from '@cache/core';
import { toast } from '../../lib/toast';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { createRow, removeRow } from '../sync/writes';
import { newItemPlace } from '../workspaces/newItemPlace';
import { saveTexts } from './saveText';

type Switch = 'title' | 'answer' | 'markers' | 'sources';

async function write(table: 'notes' | 'docs', body: string): Promise<void> {
  const place = newItemPlace();
  try {
    const row = await createRow(table, { body, ...place });
    if (table === 'docs') return toast('Saved as a doc');
    // taking it back removes the new note outright, it was never the owner's own writing
    toast('Saved as a note', {
      undo: () => void removeRow('notes', row.id).catch((e) => toastSaveFailure(failKind(e))),
    });
  } catch (e) {
    toastSaveFailure(failKind(e));
  }
}

/** The save popover's choices (remembered on this device) and what Save does with them. */
export function useSaveTurn(turn: Turn, onDone: () => void) {
  const [choice, setChoice] = useState<SaveChoice>(loadSaveChoice);
  const texts = saveTexts(turn, choice);

  return {
    choice,
    canSave: texts !== null,
    flip: (key: Switch) => setChoice((c) => ({ ...c, [key]: !c[key] })),
    setAs: (as: SaveChoice['as']) => setChoice((c) => ({ ...c, as })),
    save: () => {
      if (!texts) return;
      storeSaveChoice(choice);
      onDone();
      void (choice.as === 'doc' ? write('docs', texts.doc) : write('notes', texts.note));
    },
  };
}
