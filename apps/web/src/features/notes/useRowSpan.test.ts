// @vitest-environment jsdom
import { bodyBlocks } from '@cache/core';
import { createElement, act, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRowSpan } from './useRowSpan';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let ids = 0;
const rows = bodyBlocks.parseRows('one\ntwo\nthree', () => ++ids);
const commit = vi.fn();
const place = vi.fn();
let release: () => void = () => {};
let root: Root;
let below: Text;
/** Where the stubbed caretRangeFromPoint says the mouse is. */
let at: { node: Node; offset: number };

function Rows() {
  const box = useRef<HTMLDivElement>(null);
  const span = useRowSpan({
    box,
    rows: () => rows,
    commit,
    newId: () => ++ids,
    place,
    replaced: vi.fn(),
  });
  release = span.release;
  return createElement(
    'div',
    { ref: box, className: 'rows' },
    rows.map((r) =>
      createElement(
        'div',
        { key: r.id },
        createElement('span', { className: 'rt', onMouseDown: span.press }, r.text),
      ),
    ),
  );
}

const hosts = () => [...document.querySelectorAll<HTMLElement>('.rt')];
const text = (i: number) => hosts()[i]!.firstChild as Text;
const mouse = (type: string, init: MouseEventInit = {}, on: EventTarget = document) =>
  act(() => {
    on.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
  });
const key = (k: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  document.body.dispatchEvent(e);
  return e;
};
const copyEvent = (type: 'copy' | 'cut') => {
  const setData = vi.fn();
  const e = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    clipboardData: { setData },
  });
  act(() => {
    document.body.dispatchEvent(e);
  });
  return setData;
};
const frozen = () => hosts().map((h) => h.contentEditable);

/** Presses in row 0, drags to row 2 and lets go: rows 0..2 are selected and held. */
async function dragAcross(release = true) {
  getSelection()!.collapse(text(0), 1);
  await mouse('mousedown', { button: 0 }, hosts()[0]!);
  at = { node: text(2), offset: 2 };
  await mouse('mousemove', { buttons: 1, clientY: 50 });
  if (release) await mouse('mouseup');
}

beforeEach(() => {
  commit.mockReset();
  place.mockReset();
  document.body.innerHTML = '<div id="app"></div><p id="below">below</p>';
  below = document.getElementById('below')!.firstChild as Text;
  at = { node: below, offset: 0 };
  Object.assign(document, {
    caretRangeFromPoint: () => {
      const r = document.createRange();
      r.setStart(at.node, at.offset);
      return r;
    },
  });
  root = createRoot(document.getElementById('app')!);
  act(() => root.render(createElement(Rows)));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('a drag across rows', () => {
  it('freezes the rows once it leaves the first and holds the span after the mouse is up', async () => {
    await dragAcross();
    expect(frozen()).toEqual(['false', 'false', 'false']);
    const e = key('ArrowDown');
    expect(e.defaultPrevented).toBe(true);
    expect(place).toHaveBeenCalledWith(2, 2);
    expect(frozen()).toEqual(['plaintext-only', 'plaintext-only', 'plaintext-only']);
  });

  it('is released when the window loses focus mid-drag, instead of leaving rows stuck', async () => {
    await dragAcross(false);
    expect(frozen()[0]).toBe('false');
    at = { node: text(0), offset: 2 }; // back inside one row: nothing to hold
    await mouse('mousemove', { buttons: 1, clientY: 60 });
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(frozen()).toEqual(['plaintext-only', 'plaintext-only', 'plaintext-only']);
    place.mockReset();
    key('ArrowDown');
    expect(place).not.toHaveBeenCalled();
  });

  it('is released when a mouse move reports the button already up', async () => {
    await dragAcross(false);
    at = { node: text(0), offset: 2 };
    await mouse('mousemove', { buttons: 1, clientY: 60 });
    await mouse('mousemove', { buttons: 0, clientY: 70 });
    expect(frozen()).toEqual(['plaintext-only', 'plaintext-only', 'plaintext-only']);
  });

  it('holds the span when the drag ends below the rows', async () => {
    getSelection()!.collapse(text(1), 1);
    await mouse('mousedown', { button: 0 }, hosts()[1]!);
    at = { node: below, offset: 2 };
    await mouse('mousemove', { buttons: 1, clientY: 500 });
    await mouse('mouseup');
    expect(frozen()).toEqual(['false', 'false', 'false']);
    key('ArrowDown');
    expect(place).toHaveBeenCalledWith(2, 5);
  });

  it('lets go of the rows and the keys when told the rows were swapped', async () => {
    await dragAcross();
    act(() => release());
    expect(frozen()).toEqual(['plaintext-only', 'plaintext-only', 'plaintext-only']);
    expect(key('ArrowDown').defaultPrevented).toBe(false);
  });

  it('is dropped when the row it began in is gone', async () => {
    await dragAcross(false);
    text(0).parentElement!.remove();
    await mouse('mousemove', { buttons: 1, clientY: 60 });
    expect(frozen()).toEqual(['plaintext-only', 'plaintext-only']);
  });
});

describe('a held span and a menu', () => {
  const menu = () => {
    const ctx = document.createElement('div');
    ctx.className = 'ctx show';
    ctx.innerHTML = '<button>Copy</button>';
    document.body.append(ctx);
    return ctx;
  };

  it('leaves arrows and Enter to the open menu', async () => {
    await dragAcross();
    const ctx = menu();
    for (const k of ['ArrowDown', 'ArrowUp', 'Enter']) expect(key(k).defaultPrevented).toBe(false);
    expect(place).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
    ctx.remove();
    expect(key('ArrowUp').defaultPrevented).toBe(true);
  });

  it('keeps the span when its menu item is pressed, so Copy and Cut still find it', async () => {
    await dragAcross();
    const ctx = menu();
    await mouse('mousedown', { button: 0 }, ctx.firstElementChild!);
    expect(frozen()).toEqual(['false', 'false', 'false']);
    expect(copyEvent('copy')).toHaveBeenCalledWith('text/plain', 'ne\ntwo\nth');
    copyEvent('cut');
    expect(commit).toHaveBeenCalledTimes(1);
    expect(frozen()).toEqual(['plaintext-only', 'plaintext-only', 'plaintext-only']);
  });

  it('types over the span inside a note sheet, whose own scrim is showing', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div class="scrim show"></div>');
    await dragAcross();
    expect(key('x').defaultPrevented).toBe(true);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('keeps the span when a menu opened from the keyboard takes the focus', async () => {
    await dragAcross();
    const ctx = menu();
    act(() => {
      (ctx.firstElementChild as HTMLElement).focus();
    });
    expect(frozen()).toEqual(['false', 'false', 'false']);
    getSelection()!.setBaseAndExtent(text(0), 1, text(2), 2); // jsdom collapses it on focus; a browser keeps it
    expect(copyEvent('copy')).toHaveBeenCalledWith('text/plain', 'ne\ntwo\nth');
  });

  it('ends the span when the focus goes to something else outside the rows', async () => {
    await dragAcross();
    const field = document.createElement('input');
    document.body.append(field);
    act(() => field.focus());
    expect(frozen()).toEqual(['plaintext-only', 'plaintext-only', 'plaintext-only']);
  });

  it('ends the span on a press elsewhere', async () => {
    await dragAcross();
    await mouse('mousedown', { button: 0 }, document.getElementById('below')!);
    expect(frozen()).toEqual(['plaintext-only', 'plaintext-only', 'plaintext-only']);
  });
});

describe('typing over a held span', () => {
  it('replaces it with a typed character, AltGr included, and leaves shortcuts alone', async () => {
    await dragAcross();
    expect(key('b', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(commit).not.toHaveBeenCalled();
    const e = key('x');
    expect(e.defaultPrevented).toBe(true);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('takes an AltGr character, but not one with Meta held', async () => {
    await dragAcross();
    const altGr = { ctrlKey: true, altKey: true };
    const lower = new KeyboardEvent('keydown', {
      key: '\u0105',
      ...altGr,
      modifierAltGraph: true,
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(lower);
    expect(lower.defaultPrevented).toBe(true);
    expect(commit).toHaveBeenCalledTimes(1);
    const meta = new KeyboardEvent('keydown', {
      key: '\u0105',
      ...altGr,
      metaKey: true,
      modifierAltGraph: true,
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(meta);
    expect(meta.defaultPrevented).toBe(false);
  });

  it('deletes the span without taking the key when an IME or dead key starts', async () => {
    await dragAcross();
    const e = key('Process');
    expect(e.defaultPrevented).toBe(false);
    expect(commit).toHaveBeenCalledTimes(1);
    const merged = commit.mock.calls[0]![0] as bodyBlocks.Edit;
    expect(bodyBlocks.serializeRows(merged.rows)).toBe('oree');
  });
});
