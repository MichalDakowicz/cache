import { useEffect, useMemo, useState } from 'react';
import { listVaultItems } from '@cache/core';
import { vaultEntries, type PaletteEntry, type VaultLine } from '../../lib/palette';
import { secretsSession, useSecretsSession } from '../lock/secretsSession';

/**
 * Logins for the Ctrl K palette, only while it is open and secrets are open. They are read from
 * the vault table through the session, kept as title and username alone, and dropped the moment
 * the palette closes or secrets lock. Nothing about them reaches search, embeddings or the AI.
 */
export function useVaultPalette(open: boolean, query: string): PaletteEntry[] {
  const session = useSecretsSession();
  const [lines, setLines] = useState<VaultLine[]>([]);

  useEffect(() => {
    setLines([]);
    if (!open || !session) return;
    let live = true;
    listVaultItems(session).then(
      (items) => {
        if (live && secretsSession() === session) {
          setLines(items.map(({ id, title, username }) => ({ id, title, username })));
        }
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [open, session]);

  // lines are cleared by an effect, which runs after the render that sees the lock
  return useMemo(() => (session ? vaultEntries(lines, query) : []), [session, lines, query]);
}
