import { describe, expect, it, vi } from 'vitest';
import { focusInto, trapTab } from './trapTab';

const el = (marked = false) => ({ focus: vi.fn(), hasAttribute: () => marked });
const box = (stops: ReturnType<typeof el>[]) =>
  Object.assign(el(), {
    querySelectorAll: () => stops,
    contains: () => true,
  }) as unknown as HTMLElement & ReturnType<typeof el>;

describe('focusInto', () => {
  it('goes to the first control, without scrolling', () => {
    const [a, b] = [el(), el()];
    focusInto(box([a, b]));
    expect(a.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(b.focus).not.toHaveBeenCalled();
  });
  it('goes to the control marked data-autofocus before the first one', () => {
    const [a, b] = [el(), el(true)];
    focusInto(box([a, b]));
    expect(b.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(a.focus).not.toHaveBeenCalled();
  });
  it('goes to the box itself when it has no control', () => {
    const b = box([]);
    focusInto(b);
    expect(b.focus).toHaveBeenCalledWith({ preventScroll: true });
  });
});

describe('trapTab', () => {
  it('wraps from the last control to the first and back', () => {
    const [a, b] = [el(), el()];
    const bx = box([a, b]);
    vi.stubGlobal('document', { activeElement: b });
    const fwd = { key: 'Tab', shiftKey: false, preventDefault: vi.fn() };
    trapTab(fwd, bx);
    expect(a.focus).toHaveBeenCalled();
    vi.stubGlobal('document', { activeElement: a });
    const back = { key: 'Tab', shiftKey: true, preventDefault: vi.fn() };
    trapTab(back, bx);
    expect(b.focus).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
