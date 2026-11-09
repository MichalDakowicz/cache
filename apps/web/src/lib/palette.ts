import type { IconName } from '../ui/icons';

export type PaletteGroup = 'Go to' | 'Actions' | 'Ask';

export interface PaletteEntry {
  id: string;
  group: PaletteGroup;
  icon: IconName;
  label: string;
  keys?: string;
}

/** Local navigation and actions. Notes, docs, vault and env results join these later. */
const ENTRIES: PaletteEntry[] = [
  { id: 'go:notes', group: 'Go to', icon: 'note', label: 'Notes' },
  { id: 'go:vault', group: 'Go to', icon: 'key', label: 'Vault' },
  { id: 'go:envs', group: 'Go to', icon: 'env', label: 'Envs' },
  { id: 'go:ask', group: 'Go to', icon: 'ask', label: 'Ask' },
  { id: 'go:settings', group: 'Go to', icon: 'settings', label: 'Settings' },
  { id: 'new-note', group: 'Actions', icon: 'plus', label: 'New note', keys: 'N' },
  { id: 'new-doc', group: 'Actions', icon: 'doc', label: 'New doc', keys: 'D' },
  { id: 'lock', group: 'Actions', icon: 'lock', label: 'Lock now', keys: 'L' },
];

export function matchRange(label: string, query: string): [number, number] | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const at = label.toLowerCase().indexOf(q);
  return at < 0 ? null : [at, at + q.length];
}

export function paletteEntries(query: string): PaletteEntry[] {
  const found = ENTRIES.filter((e) => !query.trim() || matchRange(e.label, query));
  const q = query.trim();
  if (!q) return found;
  return [
    ...found,
    { id: 'ask', group: 'Ask', icon: 'ask', label: `Ask your notes: "${q}"`, keys: 'Tab' },
  ];
}
