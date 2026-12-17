// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImageOps } from '../images/types';
import { BodyEditor } from './BodyEditor';
import { useBodyEditor, type BodyEditor as Editor } from './useBodyEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let editor: Editor;
let root: Root;

const onChange = vi.fn();

function Note() {
  editor = useBodyEditor('one\ntwo\nthree', onChange);
  return <BodyEditor editor={editor} images={{} as ImageOps} />;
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

  /** Types into the focused row the way the browser would: the text changes, then input fires. */
  const type = (text: string) => {
    const host = document.activeElement as HTMLElement;
    host.textContent = text;
    act(() => {
      host.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    });
    getSelection()!.collapse(host.firstChild, text.length);
  };
  const undo = (init: KeyboardEventInit = { ctrlKey: true }) =>
    press(document.activeElement!, 'z', init);

  it('replaces everything with what is typed', () => {
    selectAll(0, 3);
    press(document.body, 'x');
    expect(editor.read()).toBe('x');
    expect(stuck()).toBe(0);
  });

  it.each([
    ['typing over it, Ctrl+Z', 'x', { ctrlKey: true }],
    ['Delete, Cmd+Z', 'Delete', { metaKey: true }],
    ['Enter, Ctrl+Z', 'Enter', { ctrlKey: true }],
  ])('brings the body back after %s, once', (_name, key, mods) => {
    selectAll(0, 3);
    press(document.body, key);
    expect(undo(mods).defaultPrevented).toBe(true);
    expect(editor.read()).toBe('one\ntwo\nthree');
    expect(hosts().map((h) => h.textContent)).toEqual(['one', 'two', 'three']);
    expect(onChange).toHaveBeenLastCalledWith('one\ntwo\nthree');
    expect(undo(mods).defaultPrevented).toBe(false);
  });

  it('leaves undo to the browser once more is typed, until that typing is undone', () => {
    selectAll(0, 3);
    press(document.body, 'x');
    type('xy');
    expect(undo().defaultPrevented).toBe(false);
    expect(editor.read()).toBe('xy');
    type('x'); // the browser's undo
    expect(undo().defaultPrevented).toBe(true);
    expect(editor.read()).toBe('one\ntwo\nthree');
  });

  it('forgets the replaced rows when the text is swapped (a synced change)', () => {
    selectAll(0, 3);
    press(document.body, 'x');
    act(() => editor.reset('x'));
    hosts()[0]!.focus();
    expect(undo().defaultPrevented).toBe(false);
    expect(editor.read()).toBe('x');
  });

  it('selects every row from an empty line', () => {
    act(() => editor.reset('one\n\nthree'));
    const empty = hosts()[1]!;
    empty.focus();
    getSelection()!.collapse(empty, 0);
    expect(press(empty, 'a', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(copied()).toBe('one\n\nthree');
  });

  it('takes in the whole body when a dragged span is held', async () => {
    await drag(true);
    expect(copied()).not.toBe('one\ntwo\nthree');
    expect(press(document.body, 'a', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(stuck()).toBe(3);
    expect(copied()).toBe('one\ntwo\nthree');
  });

  it('lets a click on the selected text go to the row, and a drag select again', async () => {
    selectAll(0, 3);
    await mouse('mousedown', { button: 0 }, hosts()[0]!);
    expect(stuck()).toBe(0);
    expect(getSelection()!.rangeCount).toBe(0); // so the browser puts a caret where pressed
    await mouse('mouseup', {}, document);
    await drag(true);
    expect(stuck()).toBe(3);
    expect(copied()).toBe('ne\ntwo\nth');
  });
});
