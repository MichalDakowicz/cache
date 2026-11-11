import type { Base } from './writes';

const known = new WeakMap<object, Base | null>();

/** Remembers which server version a note or doc was read from, so an editor can hand it back. */
export function rememberBase<T extends object>(item: T, base: Base | null): T {
  known.set(item, base);
  return item;
}

/** The base of a note or doc as it was read; none for one this page did not read from a row. */
export const baseOf = (item: object | null | undefined): Base | null =>
  (item && known.get(item)) || null;
