import { useCallback, useEffect, useMemo, useState } from 'react';

export type EditField = 'value' | 'key';
export interface Editing {
  id: string;
  field: EditField;
}
/**
 * A name being typed in the list: a new project or a file in a project. `withImport` is only on the
 * row a picked or dropped .env opened: it is the one that takes that file's text.
 */
export type Naming =
  { kind: 'project'; name: string; withImport?: true } | { kind: 'file'; projectId: string };

/** What the screen is showing on top of the data: reveals, the open editor, checks. Per file. */
export function useEnvUi(fileId: string | null) {
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<Editing | null>(null);
  const [header, setHeader] = useState<'file' | 'project' | null>(null);
  const [seed, setSeed] = useState<{ key: string; n: number } | null>(null);
  const [diff, setDiff] = useState(false);
  const [example, setExample] = useState(false);
  const [naming, setNaming] = useState<Naming | null>(null);

  // another file starts clean: nothing revealed, nothing half-edited
  useEffect(() => {
    setRevealed(new Set());
    setEditing(null);
    setHeader(null);
    setSeed(null);
    setDiff(false);
    setExample(false);
  }, [fileId]);

  const toggleShow = useCallback((id: string) => {
    setRevealed((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const edit = useCallback((id: string, field: EditField) => setEditing({ id, field }), []);
  const stopEdit = useCallback(() => setEditing(null), []);
  const seedAdd = useCallback((key: string) => setSeed((s) => ({ key, n: (s?.n ?? 0) + 1 })), []);

  return useMemo(
    () => ({
      revealed,
      toggleShow,
      editing,
      edit,
      stopEdit,
      header,
      setHeader,
      seed,
      seedAdd,
      diff,
      toggleDiff: () => setDiff((v) => !v),
      example,
      toggleExample: () => setExample((v) => !v),
      naming,
      setNaming,
    }),
    [revealed, toggleShow, editing, edit, stopEdit, header, seed, seedAdd, diff, example, naming],
  );
}
export type EnvUi = ReturnType<typeof useEnvUi>;
