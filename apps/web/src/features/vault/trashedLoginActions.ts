import {
  deleteVaultItem,
  deleteVaultItemOnLeave,
  restoreVaultItem,
  trashVaultItem,
} from '@cache/core';
import { toast } from '../../lib/toast';
import { afterMove } from '../notes/afterMove';

export interface TrashedLoginActions {
  restore: (id: string) => void;
  deleteForever: (id: string) => void;
}

interface Deps {
  reload: () => Promise<void>;
  /** Takes a login out of the Trash list at once, ahead of the server. */
  removeLocal: (id: string) => void;
}

export const FOREVER_SECONDS = 5;

/** The same moves as a note in the trash: instant, with an Undo toast, nothing asks first. */
export function buildTrashedLoginActions({ reload, removeLocal }: Deps): TrashedLoginActions {
  const run = (work: Promise<unknown>) =>
    work.then(reload, () => {
      toast('Could not reach the server');
      void reload();
    });
  return {
    restore: (id) => {
      removeLocal(id);
      const moved = restoreVaultItem(id);
      void run(moved);
      toast('Moved back to vault', {
        undo: () => void run(afterMove(moved, () => trashVaultItem(id))),
      });
    },
    deleteForever: (id) => {
      removeLocal(id);
      let settled = false;
      const settle = () => {
        settled = true;
        clearTimeout(timer);
        removeEventListener('pagehide', leave);
      };
      const fire = () => {
        if (settled) return;
        settle();
        void run(deleteVaultItem(id));
      };
      // a reload inside the undo window must not leave the login behind: a plain request dies
      // with the page, so this one is a keepalive, with the plain one only as a fallback
      const leave = () => {
        if (settled) return;
        settle();
        if (!deleteVaultItemOnLeave(id)) void run(deleteVaultItem(id));
      };
      const timer = setTimeout(fire, FOREVER_SECONDS * 1000);
      addEventListener('pagehide', leave);
      toast('Deleted for good', {
        seconds: FOREVER_SECONDS,
        undo: () => {
          settle();
          void reload();
        },
      });
    },
  };
}
