import { useEffect, useRef, useState } from 'react';
import type { CheckedLogin } from '@cache/core';
import { toast } from '../../lib/toast';
import { envsHash, vaultHash } from '../../lib/route';
import { secretsSession, useSecretsSession } from '../lock/secretsSession';
import { holdEnvFile, isEnvFile } from './envImport';
import { readImportFile, runImport } from './importFlow';
import { doneText, loginSheet, newCount, stoppedText, type SheetModel } from './importText';
import { keepSheet } from './keepText';
import { isZip, useKeepImport } from './useKeepImport';

const UNREADABLE = "Couldn't read this file.";

/**
 * The parsed file lives in this state only: closing the sheet or locking secrets drops it, and
 * so does a lock that lands while the file is still being read or imported. One import at a time.
 */
export function useImport() {
  const session = useSecretsSession();
  const [rows, setRows] = useState<CheckedLogin[] | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    if (!session) setRows(null);
  }, [session]);

  const lockedAway = () => {
    location.hash = vaultHash();
  };

  const run = async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  /** The picker always opens; the secrets check waits for the file, since a Keep zip holds none. */
  const ready = (): boolean => !running.current;

  const keep = useKeepImport(run);

  const pickSecrets = (file: File) =>
    run(async () => {
      const live = secretsSession();
      if (!live) return lockedAway();
      if (isEnvFile(file.name)) {
        // a .env goes to the envs page, which asks which project it belongs to
        const held = await holdEnvFile(file, live);
        if (held === 'locked') return lockedAway();
        if (held === 'unreadable') return toast(UNREADABLE);
        location.hash = envsHash();
        return;
      }
      const out = await readImportFile(file, live, () => secretsSession() === live);
      if (out.kind === 'rows') setRows(out.rows);
      else if (out.kind === 'unreadable') toast(UNREADABLE);
      else if (out.kind === 'offline') toast('Could not reach the server');
      else if (!secretsSession()) lockedAway();
    });

  const pick = (file: File) => (isZip(file.name) ? keep.pick(file) : pickSecrets(file));

  const close = () => {
    setRows(null);
    keep.close();
  };

  const confirm = () =>
    run(async () => {
      const live = secretsSession();
      const list = rows;
      setRows(null);
      if (!list || !live) return;
      const result = await runImport(live, list, () => secretsSession() === live);
      if (!result || (result.failed && result.imported === 0 && secretsSession() !== live)) return;
      toast(
        result.failed
          ? stoppedText(result.imported, result.fresh)
          : doneText(result.imported, list.length - newCount(list)),
      );
    });

  const model: SheetModel | null = keep.sheet
    ? keepSheet(keep.sheet)
    : rows
      ? loginSheet(rows)
      : null;

  return { model, busy, ready, pick, close, confirm: keep.sheet ? keep.confirm : confirm };
}
