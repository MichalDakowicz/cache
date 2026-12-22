import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SecretsTable, SecretSession, TrashedLogin } from '@cache/core';
import { toast } from '../../lib/toast';
import { openContextMenu, registerContextMenu } from '../../ui/menuStore';
import { secretsSession, useSecretsSession } from '../lock/secretsSession';
import { onSecretsChanged, touchesAny } from '../sync/secretsLive';
import { buildTrashedActions, type TrashedMoves } from './trashedActions';
import { trashedMenu } from './trashedMenu';

/** One kind of secret in the Trash. Every member must be stable (module level). */
export interface TrashedSource<T extends TrashedLogin> {
  /** Names only. `partial` when some of it could not be read. */
  read: (session: SecretSession) => Promise<{ items: T[]; partial: boolean }>;
  tables: readonly SecretsTable[];
  failed: string;
  ctx: string;
  moves: (item: T) => TrashedMoves;
  /** what else a pending delete takes with it */
  parentOf?: (item: T) => string;
}

/**
 * What is in the Trash while secrets are open. A device that opens secrets without asking gets it
 * as the Trash opens. Locked behind a password or biometrics, or outside the Trash, there is
 * nothing, and nothing says there could be.
 */
export function useTrashed<T extends TrashedLogin>(inTrash: boolean, source: TrashedSource<T>) {
  const session = useSecretsSession();
  const active = inTrash && session !== null;
  const [list, setList] = useState<T[]>([]);
  const ticket = useRef(0);

  const read = useCallback(
    async (quiet: boolean) => {
      const mine = ++ticket.current;
      const open = secretsSession();
      if (!open) return;
      const current = () => mine === ticket.current && secretsSession() === open;
      try {
        const { items, partial } = await source.read(open);
        if (!current()) return;
        setList(items);
        if (partial && !quiet) toast(source.failed);
      } catch {
        if (!quiet && current()) toast(source.failed);
      }
    },
    [source],
  );
  const reload = useCallback(() => read(false), [read]);

  useEffect(() => {
    setList([]);
    if (active) void reload();
    return () => {
      ticket.current += 1;
    };
  }, [active, session, reload]);

  // something moved to the Trash or restored on another device shows without a visit
  useEffect(
    () =>
      active
        ? onSecretsChanged((tables) => {
            if (touchesAny(tables, source.tables)) void read(true);
          })
        : undefined,
    [active, read, source],
  );

  const latest = useRef(list);
  const actions = useMemo(
    () =>
      buildTrashedActions(
        (id) => {
          const found = latest.current.find((i) => i.id === id);
          return found ? source.moves(found) : null;
        },
        { reload, removeLocal: (id) => setList((all) => all.filter((i) => i.id !== id)) },
      ),
    [reload, source],
  );
  useEffect(() => {
    latest.current = list;
  });

  const menuFor = useCallback(
    (id: string | undefined) => {
      const found = latest.current.find((i) => i.id === id);
      return found ? trashedMenu(found, actions) : [];
    },
    [actions],
  );
  useEffect(
    () => registerContextMenu(source.ctx, (el) => menuFor(el.dataset.id)),
    [menuFor, source],
  );
  const onMore = useCallback(
    (id: string, button: HTMLElement) => {
      const r = button.getBoundingClientRect();
      openContextMenu(menuFor(id), r.left, r.bottom + 4, source.ctx);
    },
    [menuFor, source],
  );

  const shown = list.filter(
    (i) => !actions.isPending(i.id) && !actions.isPending(source.parentOf?.(i) ?? i.id),
  );
  return { items: active ? shown : [], ctx: source.ctx, onMore, open: session !== null };
}
