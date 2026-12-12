import { useEffect, useMemo, useState, type KeyboardEvent, type RefObject } from 'react';
import { searchTerms } from '@cache/core';
import { useChatPalette } from '../ask/useChatPalette';
import { askHash } from '../ask/askRoute';
import { warmSearch } from '../ai/aiIndexing';
import { paletteKey } from './paletteKey';
import { findInLines } from '../find/findInLines';
import { IN_PREFIX, inItemEntries } from '../find/inItemEntries';
import type { FindScope } from '../find/findScope';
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
import { usePlaceNames } from '../workspaces/usePlaceNames';
import { useSearchScope } from '../workspaces/searchScope';
import { useEnvPalette } from '../envs/useEnvPalette';
import { useVaultPalette } from '../vault/useVaultPalette';
import type { ShellActions } from './useShellActions';

export function usePalette(
  open: boolean,
  onClose: () => void,
  actions: ShellActions,
  input: RefObject<HTMLInputElement>,
  scope: FindScope | null,
  onDismiss: () => void,
) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const searchScope = useSearchScope();
  const { results: found, offline, meaning } = useSearch(query, open, searchScope.workspace);
  const places = usePlaceNames(found, open && searchScope.choice === 'all');
  const vault = useVaultPalette(open, query);
  const envs = useEnvPalette(open, query);
  const chats = useChatPalette(open, query);
  const inItem = useMemo(
    () => (open && scope ? findInLines(scope.finder.lines(), query) : []),
    [open, scope, query],
  );
  const entries = useMemo(
    () => [
      ...(scope ? inItemEntries(scope.finder.kind, inItem) : []),
      ...withResults(
        paletteEntries(query),
        resultEntries(found, undefined, places),
        vault,
        envs,
        chats,
      ),
    ],
    [scope, inItem, query, found, places, vault, envs, chats],
  );
  const terms = useMemo(() => searchTerms(query), [query]);

  useEffect(() => setSelected(0), [found]);

  useEffect(() => {
    if (!open) return;
    setQuery(scope?.seed ?? '');
    setSelected(0);
    input.current?.focus();
    input.current?.select();
    warmSearch();
  }, [open, input, scope]);

  const choose = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    onClose();
    if (entry.id.startsWith(IN_PREFIX)) {
      const match = inItem[Number(entry.id.slice(IN_PREFIX.length))];
      // after the palette has let go of focus, so the caret lands in the note or doc
      if (match && scope) requestAnimationFrame(() => scope.finder.goto(match));
      return;
    }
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
    const here = e.currentTarget.querySelector<HTMLElement>(
      '[data-scope-seg] [aria-pressed="true"]',
    );
    const action = paletteKey({
      key: e.key,
      shiftKey: e.shiftKey,
      fromScope: (e.target as Element).closest('[data-scope-seg]') !== null,
      scopeShown: here !== null,
    });
    if (action === null) return;
    if (action === 'dismiss') return onDismiss();
    e.preventDefault();
    if (action === 'move') {
      if (n) setSelected((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else if (action === 'choose') choose(entries[selected]);
    else if (action === 'ask') {
      if (query.trim()) choose(entries.find((x) => x.id === 'ask'));
    } else if (action === 'to-scope') here?.focus();
    else input.current?.focus();
  };

  const change = (value: string) => {
    setQuery(value);
    setSelected(0);
  };

  const note = offlineNote(offline, query, meaning);

  return { query, terms, note, change, entries, selected, choose, onKeyDown, searchScope };
}
