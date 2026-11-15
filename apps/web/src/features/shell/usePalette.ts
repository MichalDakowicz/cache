import { useEffect, useMemo, useState, type KeyboardEvent, type RefObject } from 'react';
import { searchTerms } from '@cache/core';
import { useChatPalette } from '../ask/useChatPalette';
import { askHash } from '../ask/askRoute';
import { warmSearch } from '../ai/aiIndexing';
import { navigate } from '../../lib/nav';
import {
  CHAT_PREFIX,
  ENV_PREFIX,
  paletteEntries,
  VAULT_PREFIX,
  withResults,
  type PaletteEntry,
} from '../../lib/palette';
import { envsHash, vaultHash, type Section } from '../../lib/route';
import { offlineNote } from '../search/offlineSearch';
import { openResult } from '../search/openResult';
import { DOC_PREFIX, NOTE_PREFIX, resultEntries } from '../search/resultEntries';
import { useSearch } from '../search/useSearch';
import { useEnvPalette } from '../envs/useEnvPalette';
import { useVaultPalette } from '../vault/useVaultPalette';
import type { ShellActions } from './useShellActions';

export function usePalette(
  open: boolean,
  onClose: () => void,
  actions: ShellActions,
  input: RefObject<HTMLInputElement>,
) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const { results: found, offline, meaning } = useSearch(query, open);
  const vault = useVaultPalette(open, query);
  const envs = useEnvPalette(open, query);
  const chats = useChatPalette(open, query);
  const entries = useMemo(
    () => withResults(paletteEntries(query), resultEntries(found), vault, envs, chats),
    [query, found, vault, envs, chats],
  );
  const terms = useMemo(() => searchTerms(query), [query]);

  useEffect(() => setSelected(0), [found]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelected(0);
    input.current?.focus();
    warmSearch();
  }, [open, input]);

  const choose = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    onClose();
    if (entry.id.startsWith(NOTE_PREFIX))
      return openResult('note', entry.id.slice(NOTE_PREFIX.length), actions.go);
    if (entry.id.startsWith(DOC_PREFIX))
      return openResult('doc', entry.id.slice(DOC_PREFIX.length), actions.go);
    if (entry.id.startsWith(VAULT_PREFIX))
      return navigate(vaultHash(entry.id.slice(VAULT_PREFIX.length)));
    if (entry.id.startsWith(ENV_PREFIX))
      return navigate(envsHash(entry.id.slice(ENV_PREFIX.length)));
    if (entry.id.startsWith(CHAT_PREFIX))
      return navigate(askHash.chat(entry.id.slice(CHAT_PREFIX.length)));
    if (entry.id.startsWith('go:')) return actions.go(entry.id.slice(3) as Section);
    if (entry.id === 'new-note') return actions.newNote();
    if (entry.id === 'new-doc') return actions.newDoc();
    if (entry.id === 'lock') return actions.lock();
    if (entry.id === 'ask') return actions.ask(query.trim());
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const n = entries.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (n) setSelected((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(entries[selected]);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (query.trim()) choose(entries.find((x) => x.id === 'ask'));
    } else if (e.key === 'Escape') onClose();
  };

  const change = (value: string) => {
    setQuery(value);
    setSelected(0);
  };

  const note = offlineNote(offline, query, meaning);

  return { query, terms, note, change, entries, selected, choose, onKeyDown };
}
