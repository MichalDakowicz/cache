import { useState, type FormEvent } from 'react';
import { addServer } from '@cache/core';
import { useSecretsSession } from '../lock/secretsSession';
import { knownServers, setServers } from '../ask/toolServers';
import { useToolServers } from '../ask/useToolServers';
import { nameTaken, validAddress, validName } from './mcpText';

/** The Add a server sheet: Connect probes the address, and only a server that answered is saved. */
export function useAddServer(onClose: () => void) {
  const servers = useToolServers();
  const session = useSecretsSession();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const locked = token.trim() !== '' && session === null;
  const ready =
    validName(name) && validAddress(url) && !nameTaken(name, servers) && !locked && !busy;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setFailed(false);
    try {
      const added = await addServer(
        { name: name.trim(), url: url.trim(), ...(token.trim() ? { token } : {}) },
        session,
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

  return {
    name,
    url,
    token,
    busy,
    failed,
    ready,
    setName,
    setUrl: (v: string) => {
      setUrl(v);
      setFailed(false);
    },
    setToken,
    submit,
  };
}
