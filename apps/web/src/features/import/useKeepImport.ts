import { useEffect, useRef, useState } from 'react';
import { keepCreatePatch, markKeepDuplicates } from '@cache/core';
import { toast } from '../../lib/toast';
import { getSyncEngine } from '../sync/syncInstance';
import { keepDoneText, type KeepSheet } from './keepText';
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
      const known = (await (await getSyncEngine()).rows('notes')).map((r) => String(r.body ?? ''));
      setSheet({
        rows: markKeepDuplicates(out.notes, known),
        trashed: out.trashed,
        withImages: out.withImages,
      });
    }).catch(() => toast(UNREADABLE));

  const confirm = () =>
    run(async () => {
      const list = sheet;
      setSheet(null);
      if (!list) return;
      const patches = list.rows.filter((r) => !r.duplicate).map((r) => keepCreatePatch(r.note));
      try {
        await (await getSyncEngine()).createMany('notes', patches);
        toast(keepDoneText(patches.length, list.rows.length - patches.length));
      } catch {
        toast("Couldn't import these notes.");
      }
    });

  return { sheet, pick, close: () => setSheet(null), confirm };
}
