import { useEffect } from 'react';
import type { Box } from '../notes/sheetMotion';
import { toast } from '../../lib/toast';
import { DocView } from './DocView';
import { useDocLoad } from './useDocLoad';

interface Props {
  id: string | null;
  from: Box | null;
  closing: boolean;
  /** The page has shrunk away (or had nothing to shrink). */
  onDone: () => void;
  onClose: () => void;
  onOpenNote: (id: string) => void;
  onOpenDoc: (id: string) => void;
  onCreated: (id: string) => void;
}

export function DocScreen({ id, from, closing, onDone, onClose, ...open }: Props) {
  const load = useDocLoad(id);
  const gone = load.status === 'missing' || load.status === 'failed';
  useEffect(() => {
    if (load.status === 'failed') toast('Could not reach the server');
    if (gone) onClose();
  }, [load.status, gone, onClose]);
  const shown = load.status === 'ready';
  // a doc still loading has no page to shrink
  useEffect(() => {
    if (closing && !shown) onDone();
  }, [closing, shown, onDone]);
  if (!shown) return null;
  return (
    <DocView
      key={id ?? 'new'}
      doc={load.doc}
      motion={{ id, from, closing, onDone }}
      onClose={onClose}
      {...open}
    />
  );
}
