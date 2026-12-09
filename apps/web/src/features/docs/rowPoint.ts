interface PointApi {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
}

/** The DOM position under a screen point. */
export function caretAtPoint(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as unknown as PointApi;
  const pos = doc.caretPositionFromPoint?.(x, y);
  if (pos) return { node: pos.offsetNode, offset: pos.offset };
  const range = doc.caretRangeFromPoint?.(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

/**
 * The offset in the raw line under a click on its shown form. Shown pieces carry data-r, the
 * raw offset where their text starts; null when the click landed on something without one.
 */
export function offsetAtPoint(row: HTMLElement, x: number, y: number): number | null {
  const at = caretAtPoint(x, y);
  if (!at || !row.contains(at.node)) return null;
  const { node, offset } = at;
  const host = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(
    '[data-r]',
  );
  if (!host || !row.contains(host)) return null;
  return Number(host.dataset.r) + (node.nodeType === Node.TEXT_NODE ? offset : 0);
}

/** Which side of `box` a DOM position outside it lies on, in document order. */
export function sideOf(box: HTMLElement, node: Node, offset: number): 'before' | 'after' {
  if (node.contains(box)) {
    let child: Node = box;
    while (child.parentNode !== node) child = child.parentNode!;
    return offset <= Array.prototype.indexOf.call(node.childNodes, child) ? 'before' : 'after';
  }
  return box.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after' : 'before';
}
