// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachDrag, DRAG_THRESHOLD, type DragDeps } from './pointerDrag';

let detach: () => void = () => undefined;
let root: HTMLElement;
let card: HTMLElement;
let pill: HTMLElement;
let top: HTMLElement;

const fire = (target: EventTarget, type: string, x = 0, y = 0, init: MouseEventInit = {}) =>
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, ...init }),
  );

beforeEach(() => {
  document.body.innerHTML = `
    <div id="root"><article data-drag-table="notes" data-drag-id="n1"><h3>Quadratics</h3><button id="more">more</button></article></div>
    <button id="pill" data-drop="folder:Maths">Maths</button>
    <button id="top" data-drop="workspace:school">School</button>`;
  root = document.getElementById('root')!;
  card = root.querySelector('article')!;
  pill = document.getElementById('pill')!;
  top = document.getElementById('top')!;
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
});
afterEach(async () => {
  detach();
  // the click guard of a finished drag lets go on the next turn
  await new Promise((done) => setTimeout(done, 0));
  vi.unstubAllGlobals();
});

function setup(extra: Partial<DragDeps> = {}) {
  const onDrop = vi.fn();
  let pointer: Element | null = pill;
  detach = attachDrag({
    root,
    canDrop: (_i, t) => t.id !== 'school',
    onDrop,
    at: () => pointer,
    ...extra,
  });
  return { onDrop, point: (el: Element | null) => (pointer = el) };
}

describe('attachDrag', () => {
  it('does not start before the pointer has travelled the threshold', () => {
    setup();
    fire(card, 'pointerdown', 10, 10);
    fire(document, 'pointermove', 10 + DRAG_THRESHOLD - 2, 10);
    expect(document.querySelector('.drag-ghost')).toBeNull();
    fire(document, 'pointerup', 12, 10);
  });
  it('shows the ghost, fills the legal targets and lines the one under the pointer', () => {
    setup();
    fire(card, 'pointerdown', 10, 10);
    fire(document, 'pointermove', 40, 40);
    expect(document.querySelector('.drag-ghost')?.textContent).toBe('Quadratics');
    expect(card.classList.contains('dragging')).toBe(true);
    expect(pill.classList.contains('drop-ok')).toBe(true);
    expect(top.classList.contains('drop-ok')).toBe(false);
    expect(pill.classList.contains('drop-on')).toBe(true);
    fire(document, 'pointerup', 40, 40);
  });
  it('picks up a card by its picture, named Note when it has no words', () => {
    card.innerHTML = '<div class="card-pics"><span class="pic"><img alt=""></span></div>';
    const { onDrop } = setup();
    const img = card.querySelector('img')!;
    fire(img, 'pointerdown', 10, 10);
    const native = new Event('dragstart', { bubbles: true, cancelable: true });
    img.dispatchEvent(native);
    expect(native.defaultPrevented).toBe(true);
    fire(document, 'pointermove', 40, 40);
    expect(document.querySelector('.drag-ghost')?.textContent).toBe('Note');
    fire(document, 'pointerup', 40, 40);
    expect(onDrop).toHaveBeenCalledOnce();
  });
  it('drops on the target under the pointer and cleans up', () => {
    const { onDrop } = setup();
    fire(card, 'pointerdown', 10, 10);
    fire(document, 'pointermove', 40, 40);
    fire(document, 'pointerup', 40, 40);
    expect(onDrop).toHaveBeenCalledWith(
      { table: 'notes', id: 'n1' },
      { kind: 'folder', id: 'Maths' },
    );
    expect(document.querySelector('.drag-ghost')).toBeNull();
    expect(document.querySelector('.drop-ok, .drop-on, .dragging')).toBeNull();
  });
  it('drops nowhere over a target that changes nothing, or over the page', () => {
    const { onDrop, point } = setup();
    fire(card, 'pointerdown', 10, 10);
    fire(document, 'pointermove', 40, 40);
    point(top);
    fire(document, 'pointermove', 50, 40);
    fire(document, 'pointerup', 50, 40);
    expect(onDrop).not.toHaveBeenCalled();
  });
  it('puts the card back on Escape', () => {
    const { onDrop } = setup();
    fire(card, 'pointerdown', 10, 10);
    fire(document, 'pointermove', 40, 40);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    fire(document, 'pointerup', 40, 40);
    expect(onDrop).not.toHaveBeenCalled();
    expect(card.classList.contains('dragging')).toBe(false);
  });
  it('swallows the click of the release that follows Escape, once', () => {
    setup();
    const opened = vi.fn();
    card.addEventListener('click', opened);
    fire(card, 'pointerdown', 10, 10);
    fire(document, 'pointermove', 40, 40);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    // still held: nothing yet; the release then the click land on the card
    fire(card, 'pointerup', 10, 10);
    fire(card, 'click');
    expect(opened).not.toHaveBeenCalled();
  });
  it('does not take over the card buttons, or a finger', () => {
    const { onDrop } = setup();
    fire(root.querySelector('#more')!, 'pointerdown', 10, 10);
    fire(document, 'pointermove', 60, 60);
    fire(document, 'pointerup', 60, 60);
    expect(document.querySelector('.drag-ghost')).toBeNull();
    card.dispatchEvent(
      Object.assign(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }), {
        pointerType: 'touch',
      }),
    );
    fire(document, 'pointermove', 60, 60);
    fire(document, 'pointerup', 60, 60);
    expect(document.querySelector('.drag-ghost')).toBeNull();
    expect(onDrop).not.toHaveBeenCalled();
  });
  it('swallows the click that ends a drag, not a plain click', () => {
    setup();
    const opened = vi.fn();
    card.addEventListener('click', opened);
    fire(card, 'pointerdown', 10, 10);
    fire(document, 'pointerup', 10, 10);
    fire(card, 'click');
    expect(opened).toHaveBeenCalledTimes(1);
    fire(card, 'pointerdown', 10, 10);
    fire(document, 'pointermove', 40, 40);
    fire(document, 'pointerup', 40, 40);
    fire(card, 'click');
    expect(opened).toHaveBeenCalledTimes(1);
  });
});
