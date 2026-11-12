import { useCallback, useEffect, useState } from 'react';
import {
  forgetDevice,
  getClient,
  normaliseServerAddress,
  onSignedOut,
  restoreSession,
  signIn,
} from '@cache/core';
import { ownServerAddress } from '../../lib/ownServer';
import { wipeAiLocal } from '../ask/wipe';
import { clearAllDrafts } from '../docs/draft';
import { syncAfterAuth } from '../lock/deviceStore';
import { forgetDeviceKey } from '../lock/deviceKey';
import { isLeaving, lockState, setLockState } from '../lock/lockStore';
import { passwordTyped } from '../lock/passwordAt';
import { checkRevokedAndWipe, revokedCheckInFlight } from '../lock/revokedCheck';
import { markOpenOnce } from '../lock/tabAlive';
import { pauseSync, wipeLocalCopy } from '../sync/syncInstance';
import { useRethrow } from '../lock/useRethrow';
import { ownerOf, saveOwner, storedOwner } from './ownerMarker';
import { shouldWipeOnSignIn } from './signInWipe';

const SERVER_KEY = 'cache-server';

export interface ConnectState {
  status: 'checking' | 'idle' | 'connecting' | 'connected';
  server: string;
  wrongPassword: boolean;
  unreachable: boolean;
  rateLimited: boolean;
  setServer: (value: string) => void;
  submit: (password: string) => Promise<void>;
}

function storedServer(): string | null {
  try {
    return localStorage.getItem(SERVER_KEY);
  } catch {
    return null;
  }
}

export function useConnect(): ConnectState {
  const [status, setStatus] = useState<ConnectState['status']>('checking');
  const [server, setServerValue] = useState(() => storedServer() ?? ownServerAddress(location));
  const [wrongPassword, setWrongPassword] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const rethrow = useRethrow();

  useEffect(() => {
    const saved = storedServer();
    if (!saved) {
      setStatus('idle');
      return;
    }
    void restoreSession(saved).then(async (result) => {
      if (result.client) {
        // a restored session never signed in here: record the owner once so a later wipe check has one
        if (storedOwner() === null) {
          try {
            saveOwner(await ownerOf(result.client));
          } catch {
            /* best effort */
          }
        }
        return setStatus('connected');
      }
      // not asking the server (offline) keeps the copy, the drafts and the key for the next try
      if (result.reason === 'unreachable') return setStatus('idle');
      // the phase never reaches 'signed-out' here, so the kept key goes now, and nothing is pushed
      // until the device is known not to be removed. A refused session keeps the copy, the queue
      // and the drafts for the next sign-in, unless the server says this device was removed.
      pauseSync();
      await forgetDeviceKey().catch(() => undefined);
      await checkRevokedAndWipe();
      setStatus('idle');
    });
  }, []);

  // a lost session (expired, revoked, signed out in another tab) puts Connect over the app
  useEffect(() => {
    if (status !== 'connected') return;
    return onSignedOut(getClient(), () => {
      if (isLeaving()) return;
      // the copy, queue and drafts stay for the next sign-in to the same server, unless the
      // server says this device was removed; nothing is pushed until sign-in has checked
      pauseSync();
      void checkRevokedAndWipe();
      setLockState({ phase: 'signed-out' });
      setStatus('idle');
    });
  }, [status]);

  const setServer = useCallback((value: string) => {
    setServerValue(value);
    setWrongPassword(false);
    setUnreachable(false);
    setRateLimited(false);
  }, []);

  const submit = useCallback(
    async (password: string) => {
      const address = normaliseServerAddress(server);
      setWrongPassword(false);
      setRateLimited(false);
      if (!address) return setUnreachable(true);
      setUnreachable(false);

      // a removal check that is still on its way must not wipe a device registered below
      await revokedCheckInFlight();
      const previous = storedServer();
      const switching = address !== previous;
      // the signed-out gate keeps the app (and its unsaved work) mounted over the old client
      const gate = lockState().phase === 'signed-out';
      const another = gate && switching;

      setStatus('connecting');
      let result;
      try {
        // nothing is wiped or forgotten before the password was accepted: a typo deletes nothing
        result = await signIn(address, password, gate && !switching ? { reuse: getClient() } : {});
      } catch (err) {
        setStatus('idle');
        return rethrow(err);
      }
      if (result.ok) {
        const owner = await ownerOf(result.client);
        // a key kept for another server (or for none) opens nothing here
        if (switching) await forgetDeviceKey().catch(() => undefined);
        // another server or owner must never get the old copy shown or its queue pushed
        if (
          shouldWipeOnSignIn({
            previousServer: previous,
            address,
            previousOwner: storedOwner(),
            owner,
          })
        ) {
          clearAllDrafts();
          wipeAiLocal();
          await wipeLocalCopy().catch(() => undefined);
        }
        try {
          localStorage.setItem(SERVER_KEY, address);
        } catch {
          /* session still holds for this tab */
        }
        saveOwner(owner);
        // the device identity, policy and password time belong to the server it was set up on
        if (switching && previous !== null) forgetDevice(localStorage);
        if (another) {
          // the mounted app still holds the old server: start over on the new one, opening once
          // without a second password prompt
          passwordTyped(Date.now());
          markOpenOnce(sessionStorage);
          return location.reload();
        }
        await syncAfterAuth();
        passwordTyped(Date.now());
        setStatus('connected');
        return;
      }
      setWrongPassword(result.reason === 'wrong-password');
      setUnreachable(result.reason === 'unreachable');
      setRateLimited(result.reason === 'rate-limited');
      setStatus('idle');
    },
    [server, rethrow],
  );

  return { status, server, wrongPassword, unreachable, rateLimited, setServer, submit };
}
