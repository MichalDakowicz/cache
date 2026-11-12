export const ABOUT_MAX = 16000;

const NOTES = '[data-section="notes"]';
/** Never the vault or envs screens, and never a layer over the page (sheet, popover, menu, palette). */
const NOT_ASKABLE =
  '[data-section="vault"], [data-section="envs"], [aria-modal="true"], .palette, .pop, .ctx, .scrim';

interface Closest {
  closest(selector: string): unknown;
}
interface NodeLike {
  nodeType: number;
  parentElement: Closest | null;
}

/** The node (or the element holding it) sits in notes or docs and in no secret screen or overlay. */
export function insideNotes(node: NodeLike | null): boolean {
  if (!node) return false;
  const el = node.nodeType === 1 ? (node as unknown as Closest) : node.parentElement;
  return !!el && !!el.closest(NOTES) && !el.closest(NOT_ASKABLE);
}

interface SelectionLike {
  rangeCount: number;
  getRangeAt(i: number): { commonAncestorContainer: NodeLike };
  toString(): string;
}

/** The selected text of a field or of the page; empty when nothing is selected. */
export function selectedText(target: Element, sel: SelectionLike | null = getSelection()): string {
  const field = target.closest<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  if (field) {
    if (field.type === 'password') return '';
    const { selectionStart: a, selectionEnd: b } = field;
    return a !== null && b !== null ? field.value.slice(a, b) : '';
  }
  return String(sel ?? '');
}

/**
 * "Ask about this" is offered only for text that is inside notes or docs: the whole selection,
 * not just where the click landed. Never the vault or envs screens, a password field or a layer.
 */
export function askAboutText(
  target: Element,
  sel: SelectionLike | null = getSelection(),
): string | null {
  if (!insideNotes(target as unknown as NodeLike)) return null;
  const inField = target.closest('input, textarea') !== null;
  if (!inField) {
    if (!sel || sel.rangeCount < 1) return null;
    if (!insideNotes(sel.getRangeAt(0).commonAncestorContainer)) return null;
  }
  const text = selectedText(target, sel).trim();
  return text ? text.slice(0, ABOUT_MAX) : null;
}
