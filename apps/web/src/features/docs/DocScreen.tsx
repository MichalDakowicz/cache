import { useEffect } from 'react';
import { toast } from '../../lib/toast';
import { DocView } from './DocView';
import { useDocLoad } from './useDocLoad';

interface Props {
  id: string | null;
  onClose: () => void;
  onOpenNote: (id: string) => void;
  onOpenDoc: (id: string) => void;
  onCreated: (id: string) => void;
}

export function DocScreen({ id, onClose, ...open }: Props) {
  const load = useDocLoad(id);
  const gone = load.status === 'missing' || load.status === 'failed';
  useEffect(() => {
    if (load.status === 'failed') toast('Could not reach the server');
    if (gone) onClose();
  }, [load.status, gone, onClose]);
  if (load.status !== 'ready') return null;
  return <DocView key={id ?? 'new'} doc={load.doc} onClose={onClose} {...open} />;
}
