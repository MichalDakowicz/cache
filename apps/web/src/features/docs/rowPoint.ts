interface PointApi {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
}

/**
 * The offset in the raw line under a click on its shown form. Shown pieces carry data-r, the
 * raw offset where their text starts; null when the click landed on something without one.
 */
export function offsetAtPoint(row: HTMLElement, x: number, y: number): number | null {
  const doc = document as unknown as PointApi;
  let node: Node | null = null;
  let offset = 0;
  const pos = doc.caretPositionFromPoint?.(x, y);
  if (pos) {
    node = pos.offsetNode;
    offset = pos.offset;
  } else {
    const range = doc.caretRangeFromPoint?.(x, y);
    node = range?.startContainer ?? null;
    offset = range?.startOffset ?? 0;
  }
  if (!node || !row.contains(node)) return null;
  const host = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(
    '[data-r]',
  );
  if (!host || !row.contains(host)) return null;
  return Number(host.dataset.r) + (node.nodeType === Node.TEXT_NODE ? offset : 0);
}
