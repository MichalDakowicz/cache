// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serializeImageToken, splitImages, splitNote } from '@cache/core';
import { undoToast } from '../../lib/toast';
import { useImageOps } from '../images/useImageOps';
import { BodyEditor } from './BodyEditor';
import { useBodyEditor, type BodyEditor as Editor } from './useBodyEditor';
import { textLine, useNoteImages } from './useNoteImages';

vi.mock('../sync/useSyncStatus', () => ({ useSyncStatus: () => ({ status: { offline: false } }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
const IMG = textLine(id(1));
const HEAD = serializeImageToken({ id: id(2), place: 'header', caption: '' });

let editor: Editor;
let images: ReturnType<typeof useNoteImages>;
let root: Root;
let title = '';

function Note({ body }: { body: string }) {
  images = useNoteImages(body);
  editor = useBodyEditor(splitNote(splitImages(body).text).rest, vi.fn());
  const { ops } = useImageOps({
    kind: 'note',
    read: () => images.compose(title, editor.read()),
    write: (next) =>
      images.show(next, editor, { title: () => title, setTitle: (t) => (title = t) }),
  });
  return <BodyEditor editor={editor} images={ops} />;
}

const mount = (body: string) => {
  title = splitNote(splitImages(body).text).title;
  act(() => root.render(<Note body={body} />));
};
const rows = () => [...document.querySelectorAll<HTMLElement>('.rt')];
const figure = () => document.querySelector<HTMLElement>('.img')!;
const key = (on: Element, k: string) =>
  act(() => {
    on.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  });
const caret = (el: HTMLElement, offset: number) => {
  el.focus();
  getSelection()!.collapse(el.firstChild ?? el, offset);
};
const read = () => images.compose(title, editor.read());

beforeEach(() => {
  // jsdom lays nothing out: every caret counts as on the edge line
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  document.body.innerHTML = '<div id="app"></div>';
  root = createRoot(document.getElementById('app')!);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('an image row in the body', () => {
  it('takes the focus on Backspace below it and never merges', () => {
    mount(`T\nabove\n${IMG}\nbelow`);
    caret(rows()[1]!, 0);
    key(rows()[1]!, 'Backspace');
    expect(document.activeElement).toBe(figure());
    expect(read()).toBe(`T\nabove\n${IMG}\nbelow`);
  });

  it('loses an empty line under it on Backspace and takes the focus', () => {
    mount(`T\n${IMG}\n\nbelow`);
    caret(rows()[0]!, 0);
    key(rows()[0]!, 'Backspace');
    expect(document.activeElement).toBe(figure());
    expect(read()).toBe(`T\n${IMG}\nbelow`);
  });

  it('keeps a final image without a blank row until the person moves below it', () => {
    mount(`T\n${IMG}`);
    expect(rows()).toHaveLength(1);
    caret(rows()[0]!, 0);
    key(rows()[0]!, 'Backspace');
    expect(rows()).toHaveLength(0);
    expect(document.activeElement).toBe(figure());
    key(figure(), 'ArrowDown');
    expect(rows()).toHaveLength(1);
    expect(document.activeElement).toBe(rows()[0]);
  });

  it('is stepped onto and past with the arrows', () => {
    mount(`T\nabove\n${IMG}\nbelow`);
    caret(rows()[0]!, 0);
    key(rows()[0]!, 'ArrowDown');
    expect(document.activeElement).toBe(figure());
    key(figure(), 'ArrowDown');
    expect(document.activeElement).toBe(rows()[1]);
    key(rows()[1]!, 'ArrowUp');
    key(figure(), 'ArrowUp');
    expect(document.activeElement).toBe(rows()[0]);
  });

  it.each(['Delete', 'Backspace'])('is removed by %s and Undo puts it back', async (k) => {
    mount(`T\nabove\n${IMG}\nbelow`);
    act(() => figure().focus());
    key(figure(), k);
    expect(read()).toBe('T\nabove\nbelow');
    await act(() => new Promise((done) => requestAnimationFrame(() => done(undefined))));
    expect(document.activeElement).toBe(rows()[0]);
    act(() => undoToast());
    expect(read()).toBe(`T\nabove\n${IMG}\nbelow`);
  });

  it('is inserted at the caret on its own line, splitting the text', () => {
    mount('T\nhello world');
    caret(rows()[0]!, 5);
    act(() => editor.insertImages([IMG], editor.spot()));
    expect(read()).toBe(`T\nhello\n${IMG}\n world`);
    expect(document.activeElement).toBe(rows()[1]);
  });

  it('keeps a row under an image at the end to write in, which is not saved', () => {
    mount('');
    act(() => editor.insertImages([IMG], null));
    expect(rows()).toHaveLength(1);
    expect(read()).toBe(IMG);
  });

  it('stays an image when the note becomes a checklist', () => {
    mount(`T\nmilk\n${IMG}`);
    act(() => editor.checklist());
    expect(read()).toBe(`T\n- [ ] milk\n${IMG}`);
  });
});

it('keeps the title of a note with a header image', () => {
  mount(`${HEAD}\nCabin\nGo.`);
  expect(title).toBe('Cabin');
  expect(read()).toBe(`${HEAD}\nCabin\nGo.`);
});
