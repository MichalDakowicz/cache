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

function Note() {
  editor = useBodyEditor('one\ntwo\nthree', vi.fn());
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
