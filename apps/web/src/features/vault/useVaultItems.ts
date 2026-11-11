import { useCallback, useEffect, useRef, useState } from 'react';
import { listVaultItems, type SecretSession, type VaultItem } from '@cache/core';
import { toast } from '../../lib/toast';
import { secretsSession } from '../lock/secretsSession';
import { onSecretsChanged } from '../sync/secretsLive';
import { withoutIds } from './vaultSelection';

export interface VaultItems {
  items: VaultItem[];
  /** False until the first read has come back, so "Nothing here." never flashes. */
  loaded: boolean;
  reload: () => Promise<void>;
  /** Takes one login out of the list now and keeps it out of reads until `show` says otherwise. */
  drop: (id: string) => void;
  /** Lets a dropped login appear in reads again; the next read puts it back if the server has it. */
  show: (id: string) => void;
}

/**
 * The decrypted logins, read through the open session. The screen reloads after its own writes
 * and, quietly, when another device changes a login. Nothing is kept anywhere but in this
 * component.
 */
export function useVaultItems(session: SecretSession): VaultItems {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);
  const hidden = useRef(new Set<string>());

  const read = useCallback(
    async (quiet: boolean) => {
      const ticket = ++latest.current;
      try {
        const next = await listVaultItems(session);
        if (ticket !== latest.current) return;
        setItems(withoutIds(next, hidden.current));
        setLoaded(true);
      } catch {
        // a lock in the meantime is not a network problem; a background read keeps what is shown
        if (!quiet && ticket === latest.current && secretsSession() === session) {
          toast('Could not reach the server');
        }
      }
    },
    [session],
  );
  const reload = useCallback(() => read(false), [read]);

  const drop = useCallback((id: string) => {
    hidden.current.add(id);
    setItems((now) => now.filter((i) => i.id !== id));
  }, []);
  const show = useCallback((id: string) => void hidden.current.delete(id), []);

  useEffect(() => {
    void reload();
    return () => {
      latest.current += 1;
    };
  }, [reload]);

  useEffect(
    () =>
      onSecretsChanged((tables) => {
        if (tables.has('vault_items')) void read(true);
      }),
    [read],
  );

  return { items, loaded, reload, drop, show };
}
