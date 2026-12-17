// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { figureProps } from './figureProps';
import { ViewerDialog } from './ViewerDialog';
import type { Viewer } from './useViewer';

vi.mock('./useImageState', () => ({ useImageState: () => ({ pipeline: null, status: 'ready' }) }));
vi.mock('./useImageUrl', () => ({ useImageUrl: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ops = { open: vi.fn(), menu: vi.fn(), remove: vi.fn(), retire: vi.fn(), caption: vi.fn() };
const key = (target: Element | Window, k: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
};

describe('figure menu keys', () => {
  it('Shift+F10 and the menu key open the ⋯ menu at the figure', () => {
    for (const [k, init] of [
      ['F10', { shiftKey: true }],
      ['ContextMenu', {}],
    ] as const) {
      ops.menu.mockClear();
      const el = document.createElement('figure');
      const props = figureProps('a', ops);
      props.onKeyDown({
        key: k,
        shiftKey: !!init.shiftKey,
        target: el,
        currentTarget: el,
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      } as never);
      expect(ops.menu).toHaveBeenCalledWith('a', 16, 16);
    }
  });
});

describe('viewer Escape', () => {
  const undo: (() => void)[] = [];
  afterEach(() => undo.splice(0).forEach((f) => f()));
  const mount = (viewer: Partial<Viewer>) => {
    const host = document.createElement('div');
    document.body.append(host);
    const sheet = vi.fn();
    window.addEventListener('keydown', sheet);
    const v = { close: vi.fn(), step: vi.fn(), done: vi.fn(), closing: false, ...viewer } as Viewer;
    const token = { id: 'a', place: 'text', caption: 'x' } as never;
    const root = createRoot(host);
    undo.push(() => {
      act(() => root.unmount());
      window.removeEventListener('keydown', sheet);
      host.remove();
    });
    act(() =>
      root.render(
        <ViewerDialog viewer={v} ops={ops} shown={{ list: [token], at: 0, caption: false }} />,
      ),
    );
    return { v, sheet, box: document.querySelector<HTMLElement>('.viewer')! };
  };

  it('closes on the first press and never reaches the sheet', () => {
    const { v, sheet, box } = mount({});
    key(box, 'Escape');
    expect(v.close).toHaveBeenCalledTimes(1);
    expect(sheet).not.toHaveBeenCalled();
  });

  it('a caption field blurs first and keeps the viewer', () => {
    const { v, sheet, box } = mount({});
    const cap = box.querySelector<HTMLElement>('.viewer-cap')!;
    cap.focus();
    key(cap, 'Escape');
    expect(v.close).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(box);
    expect(sheet).not.toHaveBeenCalled();
  });

  it('Escape during the close motion finishes it at once', () => {
    const { v, box } = mount({ closing: true });
    key(box, 'Escape');
    expect(v.close).toHaveBeenCalledWith(true);
  });
});
