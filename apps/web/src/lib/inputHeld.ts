/**
 * Whether the person is in the middle of an input gesture: an IME composition or a pressed
 * pointer (a text drag, a selection). Text must not be swapped under either, and whoever
 * skipped a swap is told when the gesture ends.
 */
export function createInputHeld(target: EventTarget, win: EventTarget = target) {
  let composing = false;
  let pressed = false;
  const free = new Set<() => void>();
  const held = () => composing || pressed;

  const set = (kind: 'composing' | 'pressed', on: boolean) => {
    const before = held();
    if (kind === 'composing') composing = on;
    else pressed = on;
    if (before && !held()) [...free].forEach((fn) => fn());
  };

  const listen = (type: string, fn: () => void) => target.addEventListener(type, fn, true);
  listen('compositionstart', () => set('composing', true));
  listen('compositionend', () => set('composing', false));
  listen('pointerdown', () => set('pressed', true));
  for (const type of ['pointerup', 'pointercancel', 'dragend']) {
    listen(type, () => set('pressed', false));
  }
  // the window losing focus loses the release; an element's blur must not count, so no capture
  win.addEventListener('blur', () => set('pressed', false));

  return {
    held,
    /** Runs once each time a gesture ends. Returns what removes it. */
    onFree(fn: () => void): () => void {
      free.add(fn);
      return () => void free.delete(fn);
    },
  };
}

let shared: ReturnType<typeof createInputHeld> | undefined;

/** The one tracker for the page. */
export const pageInput = () => (shared ??= createInputHeld(document, window));
