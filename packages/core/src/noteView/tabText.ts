/**
 * Tab on a plain line. A caret gets a tab at the caret; a selection is kept and gets one tab at
 * `from` (the start of the text after any block marker). Shift+Tab removes the tab before the
 * caret, else one at `from`. Null when there is nothing to remove.
 */
export function tabText(
  text: string,
  start: number,
  end: number,
  shift: boolean,
  from = 0,
): { text: string; offset: number } | null {
  const s = Math.max(start, from);
  if (!shift) {
    const at = start === end ? s : from;
    return { text: `${text.slice(0, at)}	${text.slice(at)}`, offset: s + 1 };
  }
  const before = start === end && s > from && text[s - 1] === '	';
  // a tab right after a heading marker is read as part of it, so it sits just before `from`
  const at = before
    ? s - 1
    : text[from] === '	'
      ? from
      : from > 0 && text[from - 1] === '	'
        ? from - 1
        : -1;
  if (at < 0) return null;
  return {
    text: text.slice(0, at) + text.slice(at + 1),
    offset: s > at ? s - 1 : s,
  };
}
