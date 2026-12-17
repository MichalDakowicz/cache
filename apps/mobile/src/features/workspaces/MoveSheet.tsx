import { useEffect, useRef } from 'react';
import { useStore } from '../../lib/store';
import { Sheet } from '../../ui/Sheet';
import { useDocs } from '../docs/useDocs';
import { useNotes } from '../notes/useNotes';
import { MoveRows, type MoveTarget } from './MoveRows';
import { workspaceSheets } from './workspaceSheets';

const close = () => workspaceSheets.set({ move: null });

/** Boards 38, 47: where a note or doc can go; a tap moves it and closes the list. */
export function MoveSheet() {
  const { move } = useStore(workspaceSheets);
  const notes = useNotes().all;
  const docs = useDocs('notes').all;
  let target: MoveTarget | null = null;
  if (move?.table === 'notes') {
    const found = notes.find((n) => n.id === move.id);
    if (found && !found.trashedAt) target = { table: 'notes', item: found };
  } else if (move?.table === 'docs') {
    const found = docs.find((d) => d.id === move.id);
    if (found && !found.trashedAt) target = { table: 'docs', item: found };
  }
  // trashed or gone (here or on another device) while the list was open: nothing left to move
  useEffect(() => {
    if (move !== null && !target) close();
  }, [move, target]);
  // the last target stays while the sheet slides away, so it does not empty on the way out
  const last = useRef(target);
  if (target) last.current = target;
  return (
    <Sheet visible={target !== null} onClose={close} label="Move to">
      {last.current ? <MoveRows target={last.current} /> : null}
    </Sheet>
  );
}
