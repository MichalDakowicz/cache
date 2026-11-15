/** Remembers where focus and the selection are; the returned function puts them back. */
export function rememberFocus(): () => void {
  const el = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const sel = getSelection();
  const range = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
  return () => {
    if (!el || el === document.body || !el.isConnected) return;
    el.focus({ preventScroll: true });
    if (!range || !el.contains(range.startContainer)) return;
    const now = getSelection();
    now?.removeAllRanges();
    now?.addRange(range);
  };
}
