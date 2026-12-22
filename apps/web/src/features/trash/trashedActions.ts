import { afterMove, primeKeepalive } from '@cache/core';
import { toast } from '../../lib/toast';

export interface TrashedActions {
  restore: (id: string) => void;
  deleteForever: (id: string) => void;
  /** Inside the Undo window of a delete, or on the way to the server: not to be listed again. */
  isPending: (id: string) => boolean;
}

/** What one thing in the Trash does on the server. */
export interface TrashedMoves {
  restore: () => Promise<unknown>;
  retrash: () => Promise<unknown>;
  remove: () => Promise<unknown>;
  removeOnLeave: () => boolean;
  /** `Moved back to vault` */
  restored: string;
}

interface Deps {
  reload: () => Promise<void>;
  /** Takes it out of the Trash list at once, ahead of the server. */
  removeLocal: (id: string) => void;
}

export const FOREVER_SECONDS = 5;

/** The same moves as a note in the trash: instant, with an Undo toast, nothing asks first. */
export function buildTrashedActions(
  movesOf: (id: string) => TrashedMoves | null,
  { reload, removeLocal }: Deps,
): TrashedActions {
  const pending = new Set<string>();
  const run = (work: Promise<unknown>) =>
    work.then(reload, () => {
      toast('Could not reach the server');
      void reload();
    });
  return {
    isPending: (id) => pending.has(id),
    restore: (id) => {
      const moves = movesOf(id);
      if (!moves) return;
      removeLocal(id);
      const moved = moves.restore();
      void run(moved);
      toast(moves.restored, { undo: () => void run(afterMove(moved, moves.retrash)) });
    },
    deleteForever: (id) => {
      const moves = movesOf(id);
      if (!moves) return;
      // the leaving request needs the access token at hand, and nothing else here has asked for it
      primeKeepalive();
      pending.add(id);
      removeLocal(id);
      let settled = false;
      const settle = () => {
        settled = true;
        clearTimeout(timer);
        removeEventListener('pagehide', leave);
      };
      const remove = () => void run(moves.remove().finally(() => pending.delete(id)));
      const fire = () => {
        if (settled) return;
        settle();
        remove();
      };
      // a reload inside the undo window must not leave it behind: a plain request dies with the
      // page, so this one is a keepalive, with the plain one only as a fallback
      const leave = () => {
        if (settled) return;
        settle();
        if (!moves.removeOnLeave()) remove();
      };
      const timer = setTimeout(fire, FOREVER_SECONDS * 1000);
      addEventListener('pagehide', leave);
      toast('Deleted for good', {
        seconds: FOREVER_SECONDS,
        undo: () => {
          settle();
          pending.delete(id);
          void reload();
        },
      });
    },
  };
}
