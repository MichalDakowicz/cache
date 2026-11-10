import { useEffect, useState } from 'react';
import {
  detectAndParse,
  importLogins,
  listVaultItems,
  markDuplicates,
  type CheckedLogin,
} from '@cache/core';
import { toast } from '../../lib/toast';
import { vaultHash } from '../../lib/route';
import { secretsSession, useSecretsSession } from '../lock/secretsSession';
import { doneText, newCount, stoppedText } from './importText';

const UNREADABLE = "Couldn't read this file.";

/** The parsed file lives in this state only: closing the sheet or locking secrets drops it. */
export function useImport() {
  const session = useSecretsSession();
  const [rows, setRows] = useState<CheckedLogin[] | null>(null);

  useEffect(() => {
    if (!session) setRows(null);
  }, [session]);

  const pick = async (file: File) => {
    let parsed;
    try {
      parsed = detectAndParse(file.name, await file.text());
    } catch {
      return toast(UNREADABLE);
    }
    if (!parsed.logins.length) return toast(UNREADABLE);
    const live = secretsSession();
    if (!live) {
      location.hash = vaultHash();
      return;
    }
    try {
      setRows(markDuplicates(parsed.logins, await listVaultItems(live)));
    } catch {
      if (secretsSession()) toast('Could not reach the server');
      else location.hash = vaultHash();
    }
  };

  const close = () => setRows(null);

  const confirm = async () => {
    const live = secretsSession();
    const list = rows;
    setRows(null);
    if (!list || !live) return;
    const fresh = list.filter((r) => !r.duplicate).map((r) => r.login);
    const result = await importLogins(live, fresh);
    toast(
      result.failed
        ? stoppedText(result.imported, fresh.length)
        : doneText(result.imported, list.length - newCount(list)),
    );
  };

  return { rows, pick, close, confirm };
}
