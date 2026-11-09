import { useEffect, useMemo, useState, type KeyboardEvent, type RefObject } from 'react';
import { paletteEntries, type PaletteEntry } from '../../lib/palette';
import type { Section } from '../../lib/route';
import type { ShellActions } from './useShellActions';

export function usePalette(
  open: boolean,
  onClose: () => void,
  actions: ShellActions,
  input: RefObject<HTMLInputElement>,
) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const entries = useMemo(() => paletteEntries(query), [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelected(0);
    input.current?.focus();
  }, [open, input]);

  const choose = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    onClose();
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

  return { query, change, entries, selected, choose, onKeyDown };
}
