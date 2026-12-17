/**
 * What a line's native input may still hold. When an edit draws a text into the input other than
 * the one it reported (a typed mark moves into the faint prefix), a key that lands before the
 * redraw wins: React Native drops a JS text older than the native one. The events after it are
 * then edits of `raw`, not of the drawn text.
 */
export interface Behind {
  raw: string;
  /** When the redraw was asked for. */
  at: number;
}

/**
 * Native says nothing when it takes the redraw, but it takes it within a few frames unless a key
 * beats it, and every key renews `at`: after this long the input surely holds the drawn text.
 */
export const BEHIND_MS = 1000;

/** The span of `after` that differs from `before` (their common start and end kept), and the edit's size. */
export function editSpan(
  before: string,
  after: string,
): { from: number; to: number; cost: number } {
  let pre = 0;
  while (pre < before.length && pre < after.length && before[pre] === after[pre]) pre++;
  let suf = 0;
  const most = Math.min(before.length, after.length) - pre;
  while (suf < most && before[before.length - 1 - suf] === after[after.length - 1 - suf]) suf++;
  return {
    from: pre,
    to: after.length - suf,
    cost: before.length - pre - suf + (after.length - pre - suf),
  };
}

/**
 * Whether the input's new `text` was edited from the raw text it may still hold rather than from
 * the drawn one: the smaller edit wins. A tie goes to the drawn text, since the redraw lands within
 * frames (`- ` then a quick `-` in the new bullet). That makes `- ` then a fast
 * Backspace read as `- -`: it cannot be told from typing `-` into a new bullet. A change event always changes something, so a
 * text equal to either cannot have come from it.
 */
export function onRaw(drawn: string, text: string, behind: Behind | null, now: number): boolean {
  if (!behind || now - behind.at > BEHIND_MS) return false;
  const cost = (base: string) => (base === text ? Infinity : editSpan(base, text).cost);
  return cost(behind.raw) < cost(drawn);
}
