/** Caret helpers for the plain-text rows of the body editor. */

const textNodes = (el: HTMLElement): Text[] => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) found.push(n as Text);
  return found;
};

/** The text offset inside `el` of a DOM position in it. */
export const offsetOf = (el: HTMLElement, node: Node, offset: number): number => {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.setEnd(node, offset);
  return range.toString().length;
};

/** Selection start and end as text offsets inside the row. */
export function selectionIn(el: HTMLElement): { start: number; end: number } {
  const sel = getSelection();
  const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
  if (!range || !el.contains(range.startContainer) || !el.contains(range.endContainer)) {
    const length = el.textContent?.length ?? 0;
    return { start: length, end: length };
  }
  return {
    start: offsetOf(el, range.startContainer, range.startOffset),
    end: offsetOf(el, range.endContainer, range.endOffset),
  };
}

export function focusRow(el: HTMLElement, offset: number): void {
  el.focus();
  const range = document.createRange();
  let left = offset;
  const nodes = textNodes(el);
  const node = nodes.find((n) => (left -= n.length) <= 0);
  if (node) range.setStart(node, node.length + left);
  else range.setStart(el, el.childNodes.length);
  range.collapse(true);
  const sel = getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/** Focuses the row and selects the characters from `start` to `end`. */
export function selectInRow(el: HTMLElement, start: number, end: number): void {
  focusRow(el, start);
  const nodes = textNodes(el);
  let left = end;
  const node = nodes.find((n) => (left -= n.length) <= 0);
  const sel = getSelection();
  if (!node || !sel || !sel.rangeCount) return;
  sel.getRangeAt(0).setEnd(node, node.length + left);
}

/** True while the caret sits on the first (or last) visual line, so arrows may leave the row. */
export function onEdgeLine(el: HTMLElement, edge: 'first' | 'last'): boolean {
  const sel = getSelection();
  const range = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
  if (!range) return true;
  range.collapse(edge === 'first');
  const caret = range.getClientRects()[0];
  const box = el.getBoundingClientRect();
  if (!caret || !caret.height) return true;
  const slack = caret.height / 2;
  return edge === 'first' ? caret.top - box.top < slack : box.bottom - caret.bottom < slack;
}

/** Where the caret is on screen; falls back to the row itself at an empty line start. */
export function caretRect(el: HTMLElement): DOMRect {
  const sel = getSelection();
  const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
  const rect = range && el.contains(range.startContainer) ? range.getClientRects()[0] : undefined;
  return rect && rect.height ? rect : el.getBoundingClientRect();
}
