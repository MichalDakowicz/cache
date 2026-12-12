// @vitest-environment jsdom
import { act, createElement, useRef, type MutableRefObject } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocEdit } from '@cache/core';
import { History } from './docHistory';
import { useDocSpan } from './useDocSpan';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const lines = ['one', '**two**', 'three'];
const lineRef: MutableRefObject<string[]> = { current: lines };
const historyRef = { current: new History() };
const rest = vi.fn();
const show = vi.fn<(edit: DocEdit) => void>();
const activate = vi.fn();
const select = vi.fn();
let press: (row: number, col: number | null) => void = () => {};
let root: Root;
let at: { node: Node; offset: number };
let ed: HTMLElement;

function Doc() {
  const prose = useRef<HTMLDivElement>(null);
  press = useDocSpan({ prose, lines: lineRef, history: historyRef, rest, show, activate, select }).press;
  return createElement(
    'div',
    { ref: prose },
    createElement('div', { 'data-row': 0 }, createElement('div', { className: 'ed' }, 'one')),
    createElement(
      'div',
      { 'data-row': 1 },
      createElement('strong', { 'data-r': 2, 'data-o': 0, 'data-c': 7 }, 'two'),
    ),
    createElement('div', { 'data-row': 2 }, createElement('span', { 'data-r': 0 }, 'three')),
  );
}

const textOf = (row: number) =>
  document.querySelector(`[data-row="${row}"]`)!.firstChild!.firstChild as Text;
const mouse = (type: string, init: MouseEventInit = {}) =>
  act(() => {
    document.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
  });
const key = (k: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  document.body.dispatchEvent(e);
  return e;
};
const clip = (type: 'copy' | 'cut') => {
  const setData = vi.fn();
  const e = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    clipboardData: { setData },
  });
  document.body.dispatchEvent(e);
  return setData;
};

/** Rows 0..2 shown as plain text, with the selection across them (the editing line rested). */
const selectAcross = () => {
  ed.replaceWith(Object.assign(document.createElement('span'), { textContent: 'one' }));
  const one = document.querySelector('[data-row="0"] span')!;
  one.setAttribute('data-r', '0');
  getSelection()!.setBaseAndExtent(one.firstChild!, 1, textOf(2), 2);
};

beforeEach(() => {
  for (const f of [rest, show, activate, select]) f.mockReset();
  historyRef.current = new History();
  document.body.innerHTML = '<div id="app"></div>';
  at = { node: document.body, offset: 0 };
  Object.assign(document, {
    caretRangeFromPoint: () => {
      const r = document.createRange();
      r.setStart(at.node, at.offset);
      return r;
    },
  });
  root = createRoot(document.getElementById('app')!);
  act(() => root.render(createElement(Doc)));
  ed = document.querySelector<HTMLElement>('.ed')!;
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('a held selection across lines', () => {
  it('copies the markdown while the right-click menu is still showing', () => {
    selectAcross();
    const ctx = document.createElement('div');
    ctx.className = 'ctx show';
    document.body.append(ctx);
    expect(clip('copy')).toHaveBeenCalledWith('text/plain', 'ne\n**two**\nth');
    expect(clip('cut')).toHaveBeenCalled();
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('copies and cuts from a menu opened from the keyboard, which holds the focus', () => {
    const ctx = document.createElement('div');
    ctx.className = 'ctx show';
    ctx.innerHTML = '<button>Copy</button>';
    document.body.append(ctx);
    (ctx.firstElementChild as HTMLElement).focus();
    selectAcross(); // jsdom collapses a selection on focus; a browser keeps it
    expect(clip('copy')).toHaveBeenCalledWith('text/plain', 'ne\n**two**\nth');
    expect(clip('cut')).toHaveBeenCalled();
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('leaves copy to a field that has the focus', () => {
    selectAcross();
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    expect(clip('copy')).not.toHaveBeenCalled();
  });

  it('leaves keys to an open menu', () => {
    selectAcross();
    const ctx = document.createElement('div');
    ctx.className = 'ctx show';
    document.body.append(ctx);
    for (const k of ['ArrowDown', 'Enter', 'x']) expect(key(k).defaultPrevented).toBe(false);
    expect(show).not.toHaveBeenCalled();
    expect(activate).not.toHaveBeenCalled();
  });

  it('keeps Ctrl+B, I, E and Shift+X from reaching the browser', () => {
    selectAcross();
    for (const [k, shiftKey] of [['b', false], ['i', false], ['e', false], ['x', true]] as const) {
      expect(key(k, { ctrlKey: true, shiftKey }).defaultPrevented).toBe(true);
    }
    expect(key('a', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(show).not.toHaveBeenCalled();
  });

  it('deletes the span, as one undo step, when an IME or a dead key starts, and takes no key', () => {
    selectAcross();
    const e = key('Process');
    expect(e.defaultPrevented).toBe(false);
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]![0]).toMatchObject({ lines: ['oree'], row: 0, col: 1 });
    expect(historyRef.current.undo({ lines: ['oree'], row: 0, col: 1 })).toMatchObject({ lines });
  });

  it('types over the span', () => {
    selectAcross();
    expect(key('x').defaultPrevented).toBe(true);
    expect(show.mock.calls[0]![0].lines).toEqual(['oxree']);
  });
});

describe('a drag out of the line being edited', () => {
  const dragOut = async () => {
    getSelection()!.collapse(ed.firstChild, 1);
    press(0, null);
    at = { node: textOf(2), offset: 2 };
    await mouse('mousemove', { buttons: 1, clientY: 50 });
  };

  it('rests the line once it leaves, and keeps selecting with the mouse', async () => {
    await dragOut();
    expect(rest).toHaveBeenCalledTimes(1);
  });

  it('is ended when the window loses focus, so no listener is left behind', async () => {
    await dragOut();
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    const moved = vi.fn(() => at);
    Object.assign(document, { caretRangeFromPoint: moved });
    await mouse('mousemove', { buttons: 1, clientY: 90 });
    expect(moved).not.toHaveBeenCalled();
  });

  it('is ended by a mouse move that reports the button up', async () => {
    await dragOut();
    await mouse('mousemove', { buttons: 0, clientY: 90 });
    const moved = vi.fn(() => at);
    Object.assign(document, { caretRangeFromPoint: moved });
    await mouse('mousemove', { buttons: 1, clientY: 95 });
    expect(moved).not.toHaveBeenCalled();
  });

  it('keeps the span when the drag ends below the doc', async () => {
    const below = document.createElement('p');
    below.textContent = 'below';
    document.body.append(below);
    getSelection()!.collapse(ed.firstChild, 1);
    press(0, null);
    at = { node: below.firstChild!, offset: 2 };
    await mouse('mousemove', { buttons: 1, clientY: 500 });
    await mouse('mouseup');
    expect(activate).not.toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
  });
});
