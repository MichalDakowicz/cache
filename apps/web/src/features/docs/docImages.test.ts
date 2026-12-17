// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as core from '@cache/core';
import { addImages } from '../images/addImages';
import { toast, undoToast } from '../../lib/toast';
import { editBody } from '../notes/editBody';
import { DocEditor } from './DocEditor';
import { backspace, forwardDelete } from './docEdit';
import { insertImageLines } from './docImageInsert';
import { classify } from './docLines';
import { useDocEditor } from './useDocEditor';
import { useDocImages } from './useDocImages';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../images/addImages', () => ({
  addImages: vi.fn(),
  refused: () => false,
}));
vi.mock('../notes/editBody', () => ({ editBody: vi.fn(async () => undefined) }));
vi.mock('../../lib/toast', async (load) => {
  const real = await load<typeof import('../../lib/toast')>();
  return { ...real, toast: vi.fn(real.toast) };
});

const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
const token = (n: number, place: core.ImagePlace = 'text') =>
  core.serializeImageToken({ id: id(n), place, caption: '' });

describe('image lines', () => {
  const lines = ['a', token(1), 'b'];

  it('are their own kind, and are never merged with', () => {
    expect(classify(lines)[1]!.kind).toBe('image');
    expect(backspace(lines, 2)).toEqual({ lines, row: 1, col: 0 });
    // an empty line under one goes, and the image takes the focus
    expect(backspace(['a', token(1), ''], 2)).toEqual({ lines: ['a', token(1)], row: 1, col: 0 });
    expect(forwardDelete(lines, 0)).toEqual({ lines, row: 1, col: 0 });
  });

  it('go on a line of their own at the caret', () => {
    expect(insertImageLines(['hello'], { row: 0, col: 2 }, [token(1)]).lines).toEqual([
      'he',
      token(1),
      'llo',
    ]);
    expect(insertImageLines(['# T'], { row: 0, col: 3 }, [token(1)])).toEqual({
      lines: ['# T', token(1), ''],
      row: 2,
      col: 0,
    });
    expect(insertImageLines(['# T'], { row: 0, col: 2 }, [token(1)]).lines[0]).toBe(token(1));
    expect(insertImageLines(['x', ''], null, [token(1)])).toEqual({
      lines: ['x', token(1)],
      row: -1,
      col: 0,
    });
    expect(insertImageLines(['```', 'a', '```'], { row: 1, col: 0 }, [token(1)]).lines).toEqual([
      '```',
      'a',
      '```',
      token(1),
      '',
    ]);
  });
});

describe('the doc editor with images', () => {
  const body = [token(1, 'header'), '# T', token(2), 'below', token(3, 'attachment')].join('\n');
  let root: Root;
  let box: HTMLElement;
  let editor: ReturnType<typeof useDocEditor>;
  let images: ReturnType<typeof useDocImages>;
  const changed = vi.fn();
  const parent = vi.fn(async () => 'doc-1');
  const discard = vi.fn(async () => undefined);
  let docId: string | null = 'doc-1';
  /** The pictures the next add stores; its parent is made first, like the real one. */
  const stored = (ids: string[]) =>
    vi.mocked(addImages).mockImplementation(async (_f, p) => {
      await (p as () => Promise<unknown>)();
      return ids;
    });

  function Doc() {
    editor = useDocEditor(body, changed, false);
    images = useDocImages(editor, { parent, id: () => docId, discard });
    return createElement(
      'div',
      images.handlers,
      createElement(DocEditor, { editor, images: images.rows, onLink: () => {} }),
    );
  }
  const key = (target: Element, k: string, init: KeyboardEventInit = {}) =>
    act(() => {
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }),
      );
    });
  const figure = () => box.querySelector<HTMLElement>('.prose .img')!;

  beforeEach(() => {
    box = document.body.appendChild(document.createElement('div'));
    root = createRoot(box);
    act(() => root.render(createElement(Doc)));
  });
  afterEach(() => {
    act(() => root.unmount());
    box.remove();
    vi.clearAllMocks();
  });

  it('holds only the text and hands back the whole body', () => {
    expect(editor.lines).toEqual(['# T', token(2), 'below']);
    expect(editor.read()).toBe(body);
    expect(box.querySelector('.prose')!.textContent).not.toContain('cache-image');
  });

  it('focuses the figure on its line and moves on with the arrows', () => {
    act(() => editor.activate(1, 0));
    expect(document.activeElement).toBe(figure());
    key(figure(), 'ArrowDown');
    expect(editor.active).toBe(2);
  });

  it('removes with Backspace, and both Undo ways bring it back', () => {
    act(() => editor.activate(1, 0));
    key(figure(), 'Backspace');
    expect(editor.lines).toEqual(['# T', 'below']);
    expect(toast).toHaveBeenLastCalledWith('Image removed', expect.anything());
    act(() => undoToast());
    expect(editor.read()).toBe(body);
    act(() => editor.activate(1, 0));
    key(figure(), 'Backspace');
    act(() => editor.undo(false));
    expect(editor.read()).toBe(body);
  });

  it('undoes a removed header image', () => {
    act(() => editor.swap(core.removeImage(editor.read(), id(1))));
    expect(editor.read()).not.toContain(id(1));
    act(() => editor.undo(false));
    expect(editor.read()).toBe(body);
  });

  it('puts a pasted picture at the caret', async () => {
    stored([id(4)]);
    act(() => editor.activate(2, 5));
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    const paste = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
      clipboardData: { files: [file], getData: () => '' },
    });
    await act(async () => {
      box.querySelector('.ed')!.dispatchEvent(paste);
      await vi.waitFor(() => expect(addImages).toHaveBeenCalled());
    });
    expect(parent).toHaveBeenCalled();
    expect(editor.lines).toEqual(['# T', token(2), 'below', token(4), '']);
    expect(changed).toHaveBeenLastCalledWith(editor.read());
    expect(images.viewer.shown).toBeNull();
  });

  const paste = () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    return Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
      clipboardData: { files: [file], getData: () => '' },
    });
  };

  it('creates no doc for a picture that cannot be made', async () => {
    vi.mocked(addImages).mockResolvedValueOnce([]);
    act(() => editor.activate(2, 5));
    await act(async () => {
      box.querySelector('.ed')!.dispatchEvent(paste());
      await vi.waitFor(() => expect(addImages).toHaveBeenCalled());
    });
    expect(parent).not.toHaveBeenCalled();
  });

  it('takes back a doc it made when no picture was stored', async () => {
    docId = null;
    stored([]);
    act(() => editor.activate(2, 5));
    await act(async () => {
      box.querySelector('.ed')!.dispatchEvent(paste());
      await vi.waitFor(() => expect(discard).toHaveBeenCalled());
    });
    docId = 'doc-1';
  });

  it('writes through the saved doc once the editor is gone', async () => {
    let done!: (ids: string[]) => void;
    vi.mocked(addImages).mockImplementationOnce(async (_f, p) => {
      await (p as () => Promise<unknown>)();
      return new Promise((r) => (done = r));
    });
    act(() => editor.activate(2, 5));
    await act(async () => {
      box.querySelector('.ed')!.dispatchEvent(paste());
      await vi.waitFor(() => expect(addImages).toHaveBeenCalled());
    });
    act(() => root.unmount());
    await act(async () => done([id(4)]));
    expect(editBody).toHaveBeenCalledWith('docs', 'doc-1', expect.any(Function));
    root = createRoot(box);
  });
});
