import { isMasked, type DotenvEntry, type DotenvLine } from '@cache/core';
import { agoLabel } from '../vault/vaultText';

/** Dots that say "a secret" without saying how long it is. */
export const MASK = '••••••••••••';

const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Letters, digits and underscores, not starting with a digit. */
export const validKey = (key: string): boolean => KEY.test(key);

/** `KEY=value` as typed in the add row; null when there is no `=` or the key is not valid. */
export function parseKeyValue(input: string): { key: string; value: string } | null {
  const at = input.indexOf('=');
  if (at < 1) return null;
  const key = input.slice(0, at).trim();
  return validKey(key) ? { key, value: input.slice(at + 1).trim() } : null;
}

export const entryLines = <T extends DotenvLine>(lines: T[]): Extract<T, { type: 'entry' }>[] =>
  lines.filter((l): l is Extract<T, { type: 'entry' }> => l.type === 'entry');

export const keyCount = (lines: DotenvLine[]): number => entryLines(lines).length;

/** `6 keys`, `1 key`. */
export const keysLabel = (count: number): string => `${count} ${count === 1 ? 'key' : 'keys'}`;

/** `changed yesterday` for a day ago, `changed 3 days ago` and so on otherwise. */
export function changedWhen(iso: string, now: number = Date.now()): string {
  const ago = agoLabel(iso, now);
  return ago === '1 day ago' ? 'changed yesterday' : `changed ${ago}`;
}

/** `8 keys · changed yesterday`; the differ part is its own button, so it is not in here. */
export const metaText = (count: number, iso: string, now?: number): string =>
  `${keysLabel(count)} · ${changedWhen(iso, now)}`;

/** `2 differ from .env`, `1 differs from .env`. */
export const differLabel = (count: number): string =>
  `${count} ${count === 1 ? 'differs' : 'differ'} from .env`;

/** The value as drawn: dots while hidden, nothing for an empty value. */
export function shownValue(
  entry: Pick<DotenvEntry, 'key' | 'value' | 'masked'>,
  revealed: boolean,
): { text: string; masked: boolean } {
  const masked = isMasked(entry) && !revealed;
  return { text: masked ? (entry.value ? MASK : '') : entry.value, masked };
}

export type CopyVia = 'button' | 'menu';

/** The toast after copying a value; a hidden one clears from the clipboard (`clears` says when), a plain one does not. */
export function copyToast(
  entry: Pick<DotenvEntry, 'key' | 'value' | 'masked'>,
  via: CopyVia,
  clears: string,
): { text: string; secret: boolean } {
  if (!isMasked(entry)) return { text: `${entry.key} copied`, secret: false };
  return {
    text: via === 'menu' ? `Value copied · ${clears}` : `${entry.key} copied · ${clears}`,
    secret: true,
  };
}

export interface FileLine {
  id: string;
  name: string;
  keys: number;
  /** the keys' names, for the list search; never their values */
  keyNames: string[];
}
export interface ProjectGroup {
  id: string;
  name: string;
  files: FileLine[];
}

/** Projects with the files whose project name, file name or key names match; all when empty. */
export function filterGroups(groups: ProjectGroup[], query: string): ProjectGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  const has = (text: string) => text.toLowerCase().includes(q);
  return groups
    .map((g) => ({
      ...g,
      files: has(g.name) ? g.files : g.files.filter((f) => has(f.name) || f.keyNames.some(has)),
    }))
    .filter((g) => g.files.length > 0);
}

/** A project name guess from a dropped or picked file: `matro.env` gives `matro`; `.env` and `.env.production` give none. */
export function projectNameFor(fileName: string): string {
  const base = fileNameFor(fileName);
  if (/^\.env/i.test(base)) return '';
  return base.replace(/\.env$/i, '').trim();
}

/** The file name for a dropped file: its own. */
export const fileNameFor = (fileName: string): string =>
  (fileName.split(/[\\/]/).pop() ?? '').trim();
