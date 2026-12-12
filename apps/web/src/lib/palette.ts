import type { IconName } from '../ui/icons';
import { shortAge } from '@cache/core';

export type PaletteGroup =
  | 'In this note'
  | 'In this doc'
  | 'Notes'
  | 'Vault'
  | 'Envs'
  | 'Chats'
  | 'Go to'
  | 'Actions'
  | 'Ask';

export interface PaletteEntry {
  id: string;
  group: PaletteGroup;
  icon: IconName;
  label: string;
  keys?: string;
  /** Quiet text on the right, e.g. how old a note is. */
  hint?: string;
  /** Quiet text after the hint: the workspace, while the search covers all of them. */
  place?: string;
  /** Quiet text after the label: where in the note the words were found. */
  snippet?: string;
}

/** Local navigation and actions. Search results come first (see withResults). */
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

/** Search results lead, then vault logins; navigation, actions and ask follow, as in the prototype. */
export function withResults(
  local: PaletteEntry[],
  results: PaletteEntry[],
  vault: PaletteEntry[] = [],
  envs: PaletteEntry[] = [],
  chats: PaletteEntry[] = [],
): PaletteEntry[] {
  return [...results, ...vault, ...envs, ...chats, ...local];
}

export const VAULT_PREFIX = 'vault:';
const MAX_VAULT_ENTRIES = 5;

/** A login as the palette sees it: the title, and the username as the quiet line. Never a password. */
export interface VaultLine {
  id: string;
  title: string;
  username: string;
}

/**
 * Logins whose title or username match the query. Only ever called with logins read while
 * secrets are open; with nothing typed there is nothing to list.
 */
export function vaultEntries(logins: VaultLine[], query: string): PaletteEntry[] {
  if (!query.trim()) return [];
  return logins
    .filter((l) => matchRange(l.title, query) || matchRange(l.username, query))
    .slice(0, MAX_VAULT_ENTRIES)
    .map((l) => ({
      id: VAULT_PREFIX + l.id,
      group: 'Vault' as const,
      icon: 'key' as const,
      label: l.title,
      ...(l.username && { hint: l.username }),
    }));
}

export const CHAT_PREFIX = 'chat:';

/** Saved Ask chats as the palette sees them: the question, and how old the chat is. */
export function chatEntries(
  chats: { id: string; title: string; updatedAt: string }[],
  query: string,
  now = Date.now(),
): PaletteEntry[] {
  if (!query.trim()) return [];
  return chats.map((c) => ({
    id: CHAT_PREFIX + c.id,
    group: 'Chats' as const,
    icon: 'ask' as const,
    label: c.title,
    hint: shortAge(c.updatedAt, now),
  }));
}

export const ENV_PREFIX = 'env:';
const MAX_ENV_ENTRIES = 5;

/** An env file as the palette sees it: names only, never a key or a value. */
export interface EnvFileLine {
  id: string;
  project: string;
  file: string;
}

/** Files whose `<project> / <file>` matches the query; with nothing typed there is nothing to list. */
export function envEntries(files: EnvFileLine[], query: string): PaletteEntry[] {
  if (!query.trim()) return [];
  return files
    .map((f) => ({ id: f.id, label: `${f.project} / ${f.file}` }))
    .filter((f) => matchRange(f.label, query))
    .slice(0, MAX_ENV_ENTRIES)
    .map((f) => ({
      id: ENV_PREFIX + f.id,
      group: 'Envs' as const,
      icon: 'env' as const,
      label: f.label,
    }));
}
