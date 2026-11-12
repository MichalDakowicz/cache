import {
  createVaultItem,
  isValidTotp,
  restoreVaultItem,
  SecretsError,
  totpCode,
  trashVaultItem,
  updateVaultItem,
  type SecretSession,
  type VaultItem,
} from '@cache/core';
import { clearsIn, copyPlain, copySecret } from '../../lib/clipboard';
import { toast } from '../../lib/toast';
import { secretsSession } from '../lock/secretsSession';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { closeVaultPopOf } from './vaultPopStore';
import { changedFields, openableUrl, tidy, type LoginFields } from './vaultText';

/** Every action names a login by id and looks it up when it runs, never holding its values. */
export interface VaultActions {
  copyUsername: (id: string) => void;
  copyPassword: (id: string) => void;
  /** The code as of now, copied as plain text: it is useless in thirty seconds. */
  copyCode: (id: string) => void;
  openSite: (id: string) => void;
  /**
   * Saves a generated password onto a login; the old one goes to its history. Resolves true when
   * it was saved, false when nothing changed (locked, trashed, or the server said no). A login
   * trashed meanwhile says so and closes its popover.
   */
  setPassword: (id: string, password: string) => Promise<boolean>;
  trash: (id: string) => void;
  /**
   * Creates (`id` null) or updates, sending only what differs from `before`, the snapshot the
   * edit started from. Resolves to the saved id, or null when nothing was saved.
   */
  save: (id: string | null, fields: LoginFields, before?: VaultItem) => Promise<string | null>;
}

export interface VaultActionDeps {
  session: SecretSession;
  items: VaultItem[];
  reload: () => Promise<void>;
  /** Takes a login out of the list at once, ahead of the server, and keeps it out of reads. */
  drop: (id: string) => void;
  /** Lets a dropped login appear in reads again. */
  show: (id: string) => void;
  /** The selection leaves a login that is going away. */
  leave: (id: string) => void;
  /** Selects a login. */
  select: (id: string) => void;
}

const SERVER = 'Could not reach the server';
/** Long enough to find the button: Undo is the only way back from a delete. */
const UNDO_SECONDS = 8;

/** The actions over the latest deps; `deps.current` is read when an action runs, never before. */
export function buildVaultActions(deps: { current: VaultActionDeps }): VaultActions {
  const trashing = new Set<string>();
  const d = () => deps.current;
  const live = () => secretsSession() === d().session;
  /** The login as it is now, and only while secrets are open. */
  const find = (id: string) => (live() ? d().items.find((i) => i.id === id) : undefined);
  const refused = () => toast('Allow clipboard access to copy');

  /** The draft was meant for a login that is now in the trash: offer it a new one. */
  const offerSaveAsNew = (draft: LoginFields) => {
    const run = () => {
      if (!live()) return;
      void createVaultItem(d().session, draft).then(
        async (created) => {
          await d().reload();
          d().select(created.id);
        },
        (e: unknown) => live() && toastSaveFailure(failKind(e)),
      );
    };
    toast('This login was moved to trash', {
      seconds: UNDO_SECONDS,
      action: { label: 'Save as new', run },
    });
  };

  return {
    copyUsername: (id) => {
      const login = find(id);
      if (!login?.username) return;
      void copyPlain(login.username, 'Username copied').then((ok) => !ok && refused());
    },
    copyPassword: (id) => {
      const login = find(id);
      if (!login?.password) return;
      void copySecret(login.password, `Password copied · ${clearsIn()}`).then(
        (ok) => !ok && refused(),
      );
    },
    copyCode: (id) => {
      const login = find(id);
      if (!login || !isValidTotp(login.totp)) return;
      const { session } = d();
      void totpCode(login.totp).then(
        (code) => {
          // the lock can land while the code is being made
          if (secretsSession() === session) {
            void copyPlain(code, 'Code copied').then((ok) => !ok && refused());
          }
        },
        () => undefined,
      );
    },
    openSite: (id) => {
      const url = openableUrl(find(id)?.url ?? '');
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    },
    setPassword: async (id, password) => {
      const login = find(id);
      if (!login) return false;
      const { session } = d();
      try {
        await updateVaultItem(session, id, { password });
      } catch (e) {
        if (!live()) return false;
        // trashed meanwhile: not a network problem, and the popover has nothing left to act on
        if (e instanceof SecretsError && e.code === 'not-found') {
          toast('This login was moved to trash');
          closeVaultPopOf(id);
        } else toastSaveFailure(failKind(e));
        return false;
      }
      if (!live()) return false;
      await d().reload();
      toast(`New password saved for ${login.title} · the old one stays in history`, {
        seconds: 4,
      });
      return true;
    },
    trash: (id) => {
      if (!find(id) || trashing.has(id)) return;
      trashing.add(id);
      d().leave(id);
      d().drop(id);
      const settle = () => {
        trashing.delete(id);
        d().show(id);
      };
      void trashVaultItem(id).then(
        async () => {
          settle();
          await d().reload();
          toast('Moved to trash · 30 days to undo', {
            seconds: UNDO_SECONDS,
            undo: () => {
              void restoreVaultItem(id).then(
                async () => {
                  await d().reload();
                  if (live()) d().select(id);
                },
                () => toast(SERVER),
              );
            },
          });
        },
        async () => {
          settle();
          await d().reload();
          if (!live()) return;
          toast(SERVER);
          d().select(id);
        },
      );
    },
    save: async (id, fields, before) => {
      if (!live()) return null;
      const next = tidy(fields);
      if (!next.title) return null;
      const patch = id && before ? changedFields(before, next) : null;
      if (patch && !Object.keys(patch).length) return id;
      try {
        const { session } = d();
        const saved = id
          ? await updateVaultItem(session, id, patch ?? next)
          : await createVaultItem(session, next);
        await d().reload();
        return saved.id;
      } catch (e) {
        // the session locking mid-save discards the edit silently; the board replaces the screen
        if (!live()) return null;
        // the form stays open with the draft: trashed elsewhere is not a network problem
        if (e instanceof SecretsError && e.code === 'not-found') offerSaveAsNew(next);
        else toastSaveFailure(failKind(e));
        return null;
      }
    },
  };
}
