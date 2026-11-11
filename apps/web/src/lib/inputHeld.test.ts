import { describe, expect, it, vi } from 'vitest';
import { createInputHeld } from './inputHeld';

const fire = (target: EventTarget, type: string) => target.dispatchEvent(new Event(type));

describe('input held', () => {
  it('holds during a composition and tells when it ends', () => {
    const target = new EventTarget();
    const input = createInputHeld(target);
    const free = vi.fn();
    input.onFree(free);
    fire(target, 'compositionstart');
    expect(input.held()).toBe(true);
    fire(target, 'compositionend');
    expect(input.held()).toBe(false);
    expect(free).toHaveBeenCalledTimes(1);
  });

  it('holds while a pointer is down and lets go on up, cancel or blur', () => {
    const target = new EventTarget();
    const input = createInputHeld(target);
    for (const end of ['pointerup', 'pointercancel', 'blur']) {
      fire(target, 'pointerdown');
      expect(input.held()).toBe(true);
      fire(target, end);
      expect(input.held()).toBe(false);
    }
  });

  it('is free only when both gestures are over', () => {
    const target = new EventTarget();
    const input = createInputHeld(target);
    const free = vi.fn();
    input.onFree(free);
    fire(target, 'pointerdown');
    fire(target, 'compositionstart');
    fire(target, 'pointerup');
    expect(free).not.toHaveBeenCalled();
    fire(target, 'compositionend');
    expect(free).toHaveBeenCalledTimes(1);
  });
});
