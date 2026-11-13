import { useEffect, useRef, useState, type FormEvent } from 'react';
import { addServer, type SecretSession } from '@cache/core';
import { useSecretsSession } from '../lock/secretsSession';
import { useSecretsGate } from '../lock/secretsStore';
import { knownServers, setServers } from '../ask/toolServers';
import { useToolServers } from '../ask/useToolServers';
import { connectStep, unlockStep } from './addServerStep';
import { nameTaken, validAddress, validName } from './mcpText';

/** The Add a server sheet: Connect probes the address, and only a server that answered is saved. */
export function useAddServer(onClose: () => void) {
  const servers = useToolServers();
  const session = useSecretsSession();
  const gate = useSecretsGate();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  const ready = validName(name) && validAddress(url) && !nameTaken(name, servers) && !busy;

  const connect = async (open: SecretSession | null) => {
    setBusy(true);
    setFailed(false);
    try {
      const added = await addServer(
        { name: name.trim(), url: url.trim(), ...(token.trim() ? { token } : {}) },
        open,
      );
      if (!added.ok) return setFailed(true);
      setServers([...(knownServers() ?? []), added.server]);
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const connectRef = useRef(connect);
  connectRef.current = connect;

  // the unlock succeeded: continue with the fields as they were typed
  useEffect(() => {
    if (!unlocking || unlockStep(session !== null) !== 'connect') return;
    setUnlocking(false);
    void connectRef.current(session);
  }, [unlocking, session]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    if (connectStep(token, session !== null) === 'unlock') return setUnlocking(true);
    await connect(session);
  };

  return {
    name,
    url,
    token,
    busy,
    failed,
    ready,
    unlocking,
    gate,
    setName,
    setUrl: (v: string) => {
      setUrl(v);
      setFailed(false);
    },
    setToken,
    submit,
    cancelUnlock: () => setUnlocking(false),
  };
}
