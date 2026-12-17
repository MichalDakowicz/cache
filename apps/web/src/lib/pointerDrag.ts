import type { ContentTable } from '@cache/core';
import { parseDrop, type DropTarget } from './dropPlan';

export interface DragItem {
  table: ContentTable;
  id: string;
}

export interface DragDeps {
  /** The element whose cards (`data-drag-table`, `data-drag-id`) can be picked up. */
  root: HTMLElement;
  /** A target that would change nothing is not legal: it takes no fill and drops nowhere. */
  canDrop: (item: DragItem, target: DropTarget) => boolean;
  onDrop: (item: DragItem, target: DropTarget) => void;
  /** What is under the pointer; the page's own lookup unless a test brings one. */
  at?: (x: number, y: number) => Element | null;
}

/** A press must travel this far before it is a drag, so a click still opens the card. */
export const DRAG_THRESHOLD = 5;
const EDGE = 48;
const SCROLL = 14;

// a card of pictures alone has no words: it goes by the name its menu shows
const label = (card: HTMLElement): string =>
  card.querySelector('h3, .body p, p')?.textContent?.trim() ||
  (card.dataset.dragTable === 'docs' ? 'Doc' : 'Note');

/**
 * Pointer-event drag for cards: press and move past the threshold, a ghost follows the pointer,
 * every legal `[data-drop]` takes a faint fill and the one under the pointer a line. Release on
 * one drops; Escape or a release anywhere else puts the card back. Mouse and pen only, a finger
 * scrolls. Returns the detach function.
 */
export function attachDrag({ root, canDrop, onDrop, at }: DragDeps): () => void {
  const under = at ?? ((x, y) => document.elementFromPoint(x, y));
  let press: {
    item: DragItem;
    card: HTMLElement;
    x: number;
    y: number;
    pointer: number;
  } | null = null;
  let ghost: HTMLElement | null = null;
  let over: HTMLElement | null = null;
  let frame = 0;
  let last = { x: 0, y: 0 };

  const targets = () => [...document.querySelectorAll<HTMLElement>('[data-drop]')];
  const legal = (el: Element | null): DropTarget | null => {
    const target = parseDrop(el?.closest<HTMLElement>('[data-drop]')?.dataset.drop);
    return target && press && canDrop(press.item, target) ? target : null;
  };
  const mark = (): void => {
    const hit = under(last.x, last.y)?.closest<HTMLElement>('[data-drop]') ?? null;
    const next = legal(hit) ? hit : null;
    if (next === over) return;
    over?.classList.remove('drop-on');
    next?.classList.add('drop-on');
    over = next;
  };
  // the pill row scrolls while the pointer rests near its edge
  const scroll = (): void => {
    const row = under(last.x, last.y)?.closest<HTMLElement>('.fold-row');
    if (row) {
      const r = row.getBoundingClientRect();
      if (last.x < r.left + EDGE) row.scrollLeft -= SCROLL;
      else if (last.x > r.right - EDGE) row.scrollLeft += SCROLL;
      // the pills moved under the pointer: the outline follows what is there now
      mark();
    }
    frame = requestAnimationFrame(scroll);
  };

  const begin = (): void => {
    if (!press) return;
    getSelection()?.removeAllRanges();
    ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.textContent = label(press.card);
    document.body.append(ghost);
    press.card.classList.add('dragging');
    document.body.classList.add('dragging-card');
    for (const el of targets()) if (legal(el)) el.classList.add('drop-ok');
    frame = requestAnimationFrame(scroll);
  };

  // the click that ends a drag must not open the card it started on
  const swallow = (): void => {
    const stop = (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
  };

  // Escape ends the drag while the button is still down: its release must not open the card
  const swallowRelease = (pointer: number): void => {
    const release = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      disarm();
      swallow();
    };
    const disarm = () => {
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointerdown', disarm, true);
    };
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointerdown', disarm, true);
  };

  /** `drop`: released over a target; `escape`: cancelled by key, button still down; else aborted. */
  const finish = (how: 'drop' | 'escape' | 'abort'): void => {
    const was = press;
    const dragged = ghost !== null;
    const target = how === 'drop' && over ? legal(over) : null;
    cancelAnimationFrame(frame);
    for (const el of targets()) el.classList.remove('drop-ok', 'drop-on');
    was?.card.classList.remove('dragging');
    document.body.classList.remove('dragging-card');
    ghost?.remove();
    ghost = null;
    over = null;
    press = null;
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onCancel);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('blur', onCancel);
    if (!was) return;
    if (dragged && how === 'drop') swallow();
    else if (dragged && how === 'escape') swallowRelease(was.pointer);
    if (target) onDrop(was.item, target);
  };

  function onMove(e: PointerEvent): void {
    if (!press) return;
    last = { x: e.clientX, y: e.clientY };
    if (!ghost) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_THRESHOLD) return;
      begin();
    }
    if (ghost) {
      ghost.style.left = `${e.clientX + 14}px`;
      ghost.style.top = `${e.clientY + 14}px`;
    }
    mark();
  }
  function onUp(e: PointerEvent): void {
    if (!ghost) return finish('abort');
    last = { x: e.clientX, y: e.clientY };
    mark();
    finish('drop');
  }
  function onCancel(): void {
    finish('abort');
  }
  function onKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !ghost) return;
    e.preventDefault();
    e.stopPropagation();
    finish('escape');
  }

  const onDown = (e: PointerEvent): void => {
    if (press || e.button !== 0 || e.pointerType === 'touch' || !(e.target instanceof Element))
      return;
    if (e.target.closest('button, a, input, textarea, [contenteditable]')) return;
    const card = e.target.closest<HTMLElement>('[data-drag-table]');
    const table = card?.dataset.dragTable;
    const id = card?.dataset.dragId;
    if (!card || !id || (table !== 'notes' && table !== 'docs')) return;
    press = { item: { table, id }, card, x: e.clientX, y: e.clientY, pointer: e.pointerId };
    last = { x: e.clientX, y: e.clientY };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onCancel);
  };
  // a link or image inside a card would start the browser's own drag
  const noNative = (e: Event) => press && e.preventDefault();

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('dragstart', noNative);
  return () => {
    finish('abort');
    root.removeEventListener('pointerdown', onDown);
    root.removeEventListener('dragstart', noNative);
  };
}
