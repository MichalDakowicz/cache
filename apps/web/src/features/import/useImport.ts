import { useEffect, useRef, useState } from 'react';
import type { CheckedLogin } from '@cache/core';
import { toast } from '../../lib/toast';
import { envsHash, vaultHash } from '../../lib/route';
import { secretsSession, useSecretsSession } from '../lock/secretsSession';
import { holdEnvFile, isEnvFile } from './envImport';
import { readImportFile, runImport } from './importFlow';
import { doneText, newCount, stoppedText } from './importText';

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

  /** Whether the file picker may open: locked secrets send the person to the locked board instead. */
  const ready = (): boolean => {
    if (running.current) return false;
    if (secretsSession()) return true;
    lockedAway();
    return false;
  };

  const pick = (file: File) =>
    run(async () => {
      const live = secretsSession();
      if (!live) return lockedAway();
      if (isEnvFile(file.name)) {
        // a .env goes to the envs page, which asks which project it belongs to
        const held = await holdEnvFile(file);
        if (secretsSession() !== live) return lockedAway();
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

  const close = () => setRows(null);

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

  return { rows, busy, ready, pick, close, confirm };
}
