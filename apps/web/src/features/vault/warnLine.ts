import { reusedPasswordTitles, weakPasswordIds, type VaultItem } from '@cache/core';

const SHOWN = 2;

/** `This password is also used for Steam, Proton and 2 more.` */
export function reuseSentence(titles: string[]): string {
  const names = [...new Set(titles)];
  const head = names.slice(0, SHOWN);
  const rest = names.length - head.length;
  const list =
    rest > 0
      ? `${head.join(', ')} and ${rest} more`
      : head.length === 2
        ? `${head[0]} and ${head[1]}`
        : (head[0] ?? '');
  return `This password is also used for ${list}.`;
}

/** The one line under a login's fields: reuse first, else weak, else nothing. */
export function warnFor(id: string, items: VaultItem[]): string | null {
  const reused = reusedPasswordTitles(items).get(id);
  if (reused?.length) return reuseSentence(reused);
  return weakPasswordIds(items).includes(id) ? 'This password is weak.' : null;
}
