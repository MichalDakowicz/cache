import { useCallback, useEffect, useState } from 'react';
import {
  forgetDevice,
  getClient,
  normaliseServerAddress,
  onSignedOut,
  OWNER_KEY,
  restoreSession,
  type RestoreResult,
  shouldWipeOnSignIn,
  signIn,
} from '@cache/core';
import { REMOVED_KEY, WIPING_KEY, copyMustGo } from '../../lib/wipe';
import { onAppState } from '../../native/appState';
import { keyValue } from '../../native/storage';
import { serverFetch } from '../../lib/timedFetch';
import { syncAfterAuth } from '../device/deviceSession';
import { clearAllDrafts } from '../sync/drafts';
import { forgetSync } from '../sync/syncInstance';
import { checkRevokedAndWipe, revokedCheckInFlight } from '../device/revoked';
import { passwordTyped } from '../lock/lockApp';
import { forgetSecrets } from '../secrets/forget';
import { sessionStore, isLeaving } from './sessionStore';

const SERVER_KEY = 'cache-server';

export interface ConnectState {
  status: 'checking' | 'idle' | 'connecting' | 'connected';
  /** This phone was removed from another device: Connect says so until the next sign-in. */
  removed: boolean;
  wrongPassword: boolean;
  unreachable: boolean;
  rateLimited: boolean;
  clearErrors: () => void;
  /** Signs in; the caller clears its own password state right after. */
  submit: (address: string, password: string) => Promise<void>;
}

const read = (key: string): string | null => {
  try {
    return keyValue.getItem(key);
  } catch {
    return null;
  }
};

export const savedServer = (): string | null => read(SERVER_KEY);

/** Who this session belongs to; read from the session in hand, no network. */
async function ownerOf(client: ReturnType<typeof getClient>): Promise<string | null> {
  try {
    const { data } = await client.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

let restoring: Promise<RestoreResult> | null = null;

/** Restores the kept session, once for the app and the share window when both ask at once. */
export function restoreKept(saved: string, fetch = serverFetch): Promise<RestoreResult> {
  restoring ??= restoreSession(saved, { storage: keyValue, fetch })
    .then(async (result) => {
      // a restored session never signed in here: record the owner once so a later check has one
      if (result.client && read(OWNER_KEY) === null) {
        const owner = await ownerOf(result.client);
        if (owner) keyValue.setItem(OWNER_KEY, owner);
      }
      return result;
    })
    .finally(() => {
      restoring = null;
    });
  return restoring;
}

/** Restores the kept session, signs in, and falls back to Connect when the session is lost. */
export function useConnect(): ConnectState {
  const [status, setStatus] = useState<ConnectState['status']>('checking');
  const [removed, setRemoved] = useState(() => read(REMOVED_KEY) !== null);
  const [wrongPassword, setWrongPassword] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);

  const to = useCallback((next: ConnectState['status']) => {
    setStatus(next);
    sessionStore.set({ status: next });
  }, []);

  useEffect(() => {
    // the share window may have restored it already: a second client would orphan its subscriptions
    if (sessionStore.get().status === 'connected') return to('connected');
    const saved = savedServer();
    if (!saved) return to('idle');
    void restoreKept(saved).then(async (result) => {
      if (result.client) return to('connected');
      // not asking the server (offline) keeps everything for the next try
      if (result.reason === 'unreachable') return to('idle');
      // a session that ended is no reason to keep the key to the secrets
      forgetSecrets();
      // only the server saying this phone was removed wipes anything
      await checkRevokedAndWipe();
      setRemoved(read(REMOVED_KEY) !== null);
      to('idle');
    });
  }, [to]);

  // the token refreshes only while the app is in front, as the Supabase React Native guide has it
  useEffect(() => {
    if (status !== 'connected') return;
    const auth = getClient().auth;
    void auth.startAutoRefresh();
    const stop = onAppState(
      (active) => void (active ? auth.startAutoRefresh() : auth.stopAutoRefresh()),
    );
    return () => {
      stop();
      void auth.stopAutoRefresh();
    };
  }, [status]);

  // a lost session (expired, ended from another device) puts Connect over the app
  useEffect(() => {
    if (status !== 'connected') return;
    return onSignedOut(getClient(), () => {
      if (isLeaving()) return;
      forgetSecrets();
      void checkRevokedAndWipe().then(() => setRemoved(read(REMOVED_KEY) !== null));
      to('idle');
    });
  }, [status, to]);

  // a removal ends the session from inside (heartbeat, live feed): Connect follows the store
  useEffect(
    () =>
      sessionStore.subscribe(() => {
        const next = sessionStore.get().status;
        if (next === 'idle') {
          setRemoved(read(REMOVED_KEY) !== null);
          setStatus('idle');
        }
      }),
    [],
  );

  const clearErrors = useCallback(() => {
    setWrongPassword(false);
    setUnreachable(false);
    setRateLimited(false);
  }, []);

  const submit = useCallback(
    async (server: string, password: string) => {
      const address = normaliseServerAddress(server);
      clearErrors();
      if (!address) return setUnreachable(true);
      // a removal check that is still on its way must not wipe a device registered below
      await revokedCheckInFlight();
      const previous = savedServer();
      to('connecting');
      let result;
      try {
        // nothing is forgotten before the password was accepted: a typo deletes nothing
        result = await signIn(address, password, { storage: keyValue, fetch: serverFetch });
      } catch {
        // anything unexpected reads as no answer, never as a crash
        setUnreachable(true);
        return to('idle');
      }
      if (!result.ok) {
        setWrongPassword(result.reason === 'wrong-password');
        setUnreachable(result.reason === 'unreachable');
        setRateLimited(result.reason === 'rate-limited');
        return to('idle');
      }
      const owner = await ownerOf(result.client);
      const previousOwner = read(OWNER_KEY);
      keyValue.setItem(SERVER_KEY, address);
      if (owner) keyValue.setItem(OWNER_KEY, owner);
      const removedBefore = copyMustGo({
        removedNotice: read(REMOVED_KEY) !== null,
        wipeUnfinished: read(WIPING_KEY) !== null,
      });
      // the device identity, policy and password time belong to the server and owner it was set up on
      if (
        removedBefore ||
        shouldWipeOnSignIn({ previousServer: previous, address, previousOwner, owner })
      ) {
        forgetDevice(keyValue);
        // their unsaved text belongs to the other server or owner too
        clearAllDrafts();
        // the notes of the other server or owner must not stay on this phone
        forgetSync();
      }
      keyValue.removeItem(REMOVED_KEY);
      keyValue.removeItem(WIPING_KEY);
      setRemoved(false);
      await syncAfterAuth();
      passwordTyped(Date.now());
      to('connected');
    },
    [clearErrors, to],
  );

  return { status, removed, wrongPassword, unreachable, rateLimited, clearErrors, submit };
}
