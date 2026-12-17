// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocEditor } from './DocEditor';
import { useDocEditor, type DocEditor as Editor } from './useDocEditor';
import type { DocImageRows } from './useDocImages';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// a heading, a table, a code block and a trailing empty line: what the shown doc maps back from
const BODY = [
  '# Title',
  '**bold** text',
  '| a | b |',
  '| - | - |',
  '| 1 | 2 |',
  '```',
  'code',
  '```',
  '',
].join('\n');

let editor: Editor;
let root: Root;
const changed = vi.fn();

function Doc() {
  editor = useDocEditor(BODY, changed, false);
  return <DocEditor editor={editor} onLink={vi.fn()} images={{} as DocImageRows} />;
}

const press = (on: EventTarget, key: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  act(() => {
    on.dispatchEvent(e);
  });
  return e;
};
const copied = () => {
  const setData = vi.fn();
  const e = Object.assign(new Event('copy', { bubbles: true, cancelable: true }), {
    clipboardData: { setData },
  });
  document.body.dispatchEvent(e);
  return setData.mock.calls[0]?.[1];
};

/** Ctrl+A on the second line, `whole` being the selection the first press leaves behind. */
const selectAll = (whole: boolean) => {
  act(() => editor.activate(1, 0));
  const ed = document.querySelector<HTMLElement>('.ed')!;
  ed.focus();
  const text = ed.firstChild!;
  getSelection()!.setBaseAndExtent(text, 0, text, whole ? text.textContent!.length : 0);
  return press(ed, 'a', { ctrlKey: true });
};

beforeEach(() => {
  changed.mockReset();
  document.body.innerHTML = '<div id="app"></div>';
  root = createRoot(document.getElementById('app')!);
  act(() => root.render(<Doc />));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('Ctrl+A twice in a doc', () => {
  it('leaves the first press to the browser', () => {
    expect(selectAll(false).defaultPrevented).toBe(false);
    expect(document.querySelector('.ed')).not.toBeNull();
  });

  it('selects the whole markdown on the second', () => {
    expect(selectAll(true).defaultPrevented).toBe(true);
    expect(document.querySelector('.ed')).toBeNull();
    expect(copied()).toBe(BODY);
    expect(press(document.body, 'a', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(copied()).toBe(BODY);
  });

  it('clears the doc with Delete, and undo brings it back', () => {
    selectAll(true);
    press(document.body, 'Delete');
    expect(changed).toHaveBeenLastCalledWith('');
    press(document.querySelector('.ed')!, 'z', { ctrlKey: true });
    expect(changed).toHaveBeenLastCalledWith(BODY);
  });

  it('replaces everything with what is typed', () => {
    selectAll(true);
    press(document.body, 'x');
    expect(editor.read()).toBe('x');
  });

  it('collapses on Escape, keeping the text', () => {
    selectAll(true);
    expect(press(document.body, 'Escape').defaultPrevented).toBe(true);
    expect(getSelection()!.rangeCount).toBe(0);
    expect(editor.read()).toBe(BODY);
    expect(changed).not.toHaveBeenCalled();
  });

  /** A text node of a shown line. */
  const shown = (row: number) =>
    document
      .querySelector(`[data-row="${row}"] [data-r]`)!
      .firstChild!;
  const mouse = (type: string, on: EventTarget, init: MouseEventInit = {}) =>
    act(() => {
      on.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
    });
  /** What the browser would report under the pointer. */
  const under = (row: number, offset: number) =>
    Object.assign(document, {
      caretRangeFromPoint: () => {
        const r = document.createRange();
        r.setStart(shown(row), offset);
        return r;
      },
    });

  afterEach(() => void Reflect.deleteProperty(document, 'caretRangeFromPoint'));

  it('takes in the whole doc when a dragged span is held', () => {
    getSelection()!.setBaseAndExtent(shown(0), 2, shown(1), 2);
    expect(copied()).not.toBe(BODY);
    expect(press(document.body, 'a', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(copied()).toBe(BODY);
  });

  it('selects all from a table cell', () => {
    act(() => editor.activate(4, 2));
    const ed = document.querySelector<HTMLElement>('.ed')!;
    ed.focus();
    expect(ed.textContent).toBe('1');
    getSelection()!.setBaseAndExtent(ed.firstChild!, 0, ed.firstChild!, 1);
    expect(press(ed, 'a', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(copied()).toBe(BODY);
  });

  it('selects all from an empty line', () => {
    act(() => editor.activate(8, 0));
    const ed = document.querySelector<HTMLElement>('.ed')!;
    ed.focus();
    expect(press(ed, 'a', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(copied()).toBe(BODY);
  });

  it('puts the caret where the selected text is clicked, and a drag selects again', () => {
    selectAll(true);
    under(0, 2);
    mouse('mousedown', document.querySelector('[data-row="0"]')!, { button: 0 });
    expect(getSelection()!.rangeCount).toBe(0);
    mouse('mouseup', document);
    expect(editor.active).toBe(0);
    const ed = document.querySelector('.ed')!;
    expect(getSelection()!.anchorNode).toBe(ed.firstChild);
    expect(getSelection()!.anchorOffset).toBe(4); // past the "# " the shown heading hides

    selectAll(true);
    under(0, 2);
    mouse('mousedown', document.querySelector('[data-row="0"]')!, { button: 0 });
    getSelection()!.setBaseAndExtent(shown(0), 2, shown(1), 2); // the browser's own drag
    mouse('mouseup', document);
    expect(document.querySelector('.ed')).toBeNull();
    expect(copied()).not.toBe(BODY);
    expect(copied()).toContain('tle\n**bo');
  });
});

