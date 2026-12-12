import { useEffect, useRef, useState } from 'react';
import { keepCreatePatch } from '@cache/core';
import { toast } from '../../lib/toast';
import { getSyncEngine } from '../sync/syncInstance';
import { newItemPlace } from '../workspaces/newItemPlace';
import { keepDoneText, type KeepSheet } from './keepText';
import { checkKeepRows, markAgainstCopy } from './keepCheck';
import { readKeepFile, type KeepRead } from './keepRead';

const UNREADABLE = "Couldn't read this file.";

export const isZip = (name: string): boolean => /\.zip$/i.test(name);

/**
 * A Keep Takeout zip: read in a worker, checked against this device's copy, written to its
 * queue like typed notes. `run` is the one-import-at-a-time guard of the row.
 */
export function useKeepImport(run: (work: () => Promise<void>) => Promise<void>) {
  const [sheet, setSheet] = useState<KeepSheet | null>(null);
  const reading = useRef<KeepRead | null>(null);
  const alive = useRef(true);

  // set on every mount: StrictMode and HMR mount, unmount and mount again
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      reading.current?.cancel();
    };
  }, []);

  const pick = (file: File) =>
    run(async () => {
      const read = readKeepFile(file);
      reading.current = read;
      const out = await read.result;
      reading.current = null;
      if (!alive.current) return;
      if (out.kind === 'unreadable') return toast(UNREADABLE);
      const rows = await checkKeepRows(await getSyncEngine(), out.notes);
      if (!alive.current) return;
      if (!rows) return toast('Could not reach the server');
      setSheet({ rows, trashed: out.trashed, withImages: out.withImages });
    }).catch(() => toast(UNREADABLE));

  const confirm = () => {
    const place = newItemPlace();
    return run(async () => {
      const list = sheet;
      setSheet(null);
      if (!list) return;
      try {
        const engine = await getSyncEngine();
        // the copy may have changed since the sheet opened: only what is still new is written
        const fresh = await markAgainstCopy(
          engine,
          list.rows.map((r) => r.note),
        );
        const patches = fresh
          .filter((r) => !r.duplicate)
          .map((r) => ({ ...keepCreatePatch(r.note), ...place }));
        await engine.createMany('notes', patches);
        toast(keepDoneText(patches.length, fresh.length - patches.length));
      } catch {
        toast("Couldn't import these notes.");
      }
    });
  };

  return { sheet, pick, close: () => setSheet(null), confirm };
}
