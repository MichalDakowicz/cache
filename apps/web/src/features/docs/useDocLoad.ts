import { useEffect, useState } from 'react';
import { getDoc } from '@cache/core';
import type { Doc } from '@cache/core';

export type DocLoad =
  { status: 'loading' } | { status: 'missing' } | { status: 'ready'; doc: Doc | null };

/** Reads the doc once; the editor owns the text from then on. A null id is a new, unsaved doc. */
export function useDocLoad(id: string | null): DocLoad {
  const [load, setLoad] = useState<DocLoad>(
    id ? { status: 'loading' } : { status: 'ready', doc: null },
  );
  useEffect(() => {
    if (!id) return setLoad({ status: 'ready', doc: null });
    let live = true;
    setLoad({ status: 'loading' });
    getDoc(id).then(
      (doc) => live && setLoad(doc ? { status: 'ready', doc } : { status: 'missing' }),
      () => live && setLoad({ status: 'missing' }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  return load;
}
