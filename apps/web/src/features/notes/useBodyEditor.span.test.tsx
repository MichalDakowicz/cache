// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BodyEditor } from './BodyEditor';
import { useBodyEditor, type BodyEditor as Editor } from './useBodyEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let editor: Editor;
let root: Root;

function Note() {
  editor = useBodyEditor('one\ntwo\nthree', vi.fn());
  return <BodyEditor editor={editor} />;
}

const hosts = () => [...document.querySelectorAll<HTMLElement>('.rt')];
const stuck = () => hosts().filter((h) => h.contentEditable === 'false').length;
const mouse = (type: string, init: MouseEventInit, on: EventTarget) =>
  act(() => {
    on.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
  });

/** Presses in the first row and drags into the last: the rows freeze. */
async function drag(up: boolean) {
  const first = hosts()[0]!;
  getSelection()!.collapse(first.firstChild, 1);
  await mouse('mousedown', { button: 0 }, first);
  Object.assign(document, {
    caretRangeFromPoint: () => {
      const r = document.createRange();
      r.setStart(hosts()[2]!.firstChild!, 2);
      return r;
    },
  });
  await mouse('mousemove', { buttons: 1, clientY: 50 }, document);
  if (up) await mouse('mouseup', {}, document);
}

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  root = createRoot(document.getElementById('app')!);
  act(() => root.render(<Note />));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('the body editor with a span held', () => {
  it('freezes the rows while a span is held', async () => {
    await drag(true);
    expect(stuck()).toBe(3);
  });

  it.each([
    ['a checklist', () => editor.checklist()],
    ['a tag', () => editor.addTag()],
    ['a reminder', () => editor.remind()],
    ['a toggled row', () => editor.toggle(editor.rows[0]!.id)],
  ])('gives the rows back when %s is committed', async (_name, run) => {
    await drag(true);
    act(run);
    expect(stuck()).toBe(0);
  });

  it('lets go of the span and its keys when the text is swapped (a synced change)', async () => {
    await drag(true);
    act(() => editor.reset('a\nb'));
    expect(stuck()).toBe(0);
    const e = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
    document.body.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    expect(editor.read()).toBe('a\nb');
  });

  it('drops a drag in progress when the text is swapped under it', async () => {
    await drag(false);
    expect(stuck()).toBe(3);
    act(() => editor.reset('a\nb\nc'));
    await mouse('mousemove', { buttons: 1, clientY: 80 }, document);
    expect(stuck()).toBe(0);
  });
});

describe('Ctrl+A twice in a note body', () => {
  const press = (on: EventTarget, key: string, init: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    act(() => {
      on.dispatchEvent(e);
    });
    return e;
  };
  const selectAll = (from: number, to: number) => {
    const host = hosts()[1]!;
    host.focus();
    getSelection()!.setBaseAndExtent(host.firstChild!, from, host.firstChild!, to);
    return press(host, 'a', { ctrlKey: true });
  };
  const copied = () => {
    const setData = vi.fn();
    const e = Object.assign(new Event('copy', { bubbles: true, cancelable: true }), {
      clipboardData: { setData },
    });
    document.body.dispatchEvent(e);
    return setData.mock.calls[0]?.[1];
  };

  it('leaves the first press to the browser', () => {
    expect(selectAll(1, 1).defaultPrevented).toBe(false);
    expect(stuck()).toBe(0);
  });

  it('selects every row on the second, and copy and Delete take them all', () => {
    expect(selectAll(0, 3).defaultPrevented).toBe(true);
    expect(stuck()).toBe(3);
    expect(press(document.body, 'a', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(copied()).toBe('one\ntwo\nthree');
    press(document.body, 'Delete');
    expect(editor.read()).toBe('');
    expect(stuck()).toBe(0);
  });

  it('collapses on Escape, keeping the text', () => {
    selectAll(0, 3);
    expect(press(document.body, 'Escape').defaultPrevented).toBe(true);
    expect(getSelection()!.rangeCount).toBe(0);
    expect(stuck()).toBe(0);
    expect(editor.read()).toBe('one\ntwo\nthree');
  });
});
