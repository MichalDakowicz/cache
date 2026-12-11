// @vitest-environment jsdom
import { bodyBlocks } from '@cache/core';
import { afterEach, describe, expect, it } from 'vitest';
import { selectedRowSpan, spotOf } from './rowSpanDom';

const rowsOf = (body: string) => {
  let n = 0;
  return bodyBlocks.parseRows(body, () => ++n);
};

/** The rows as shown: a marker (box, dot or number) then the editable text. */
function show(rows: bodyBlocks.Row[]): HTMLElement {
  const box = document.createElement('div');
  box.innerHTML = rows
    .map((r) => `<div class="row"><span class="dot"></span><span class="rt">${r.text}</span></div>`)
    .join('');
  document.body.replaceChildren(box);
  return box;
}

const textIn = (box: HTMLElement, index: number) =>
  box.children[index]!.querySelector('.rt')!.firstChild!;
const select = (a: Node, ao: number, b: Node, bo: number) =>
  getSelection()!.setBaseAndExtent(a, ao, b, bo);

afterEach(() => document.body.replaceChildren());

describe('spotOf', () => {
  const rows = rowsOf('milk\n- [ ] eggs\n1. one\n\nend');

  it('reads a character of a row, however the list marker looks', () => {
    const box = show(rows);
    expect(spotOf(box, rows, textIn(box, 1), 2)).toEqual({ index: 1, col: 2 });
    expect(spotOf(box, rows, textIn(box, 2), 3)).toEqual({ index: 2, col: 3 });
  });

  it('puts a marker before the text at 0 and one in the gap after it at the end', () => {
    const box = show(rows);
    const row = box.children[1]!;
    expect(spotOf(box, rows, row.querySelector('.dot')!, 0)).toEqual({ index: 1, col: 0 });
    expect(spotOf(box, rows, row, 0)).toEqual({ index: 1, col: 0 });
    expect(spotOf(box, rows, row, 2)).toEqual({ index: 1, col: rows[1]!.text.length });
  });

  it('reads the box itself between rows, and past the last one', () => {
    const box = show(rows);
    expect(spotOf(box, rows, box, 2)).toEqual({ index: 2, col: 0 });
    expect(spotOf(box, rows, box, 99)).toEqual({ index: 4, col: 3 });
  });

  it('is null outside the rows', () => {
    const box = show(rows);
    expect(spotOf(box, rows, document.body, 0)).toBeNull();
  });
});

describe('selectedRowSpan', () => {
  const rows = rowsOf('one\ntwo\nthree');
  const around = () => {
    const box = show(rows);
    const above = document.createElement('p');
    const below = document.createElement('p');
    above.textContent = 'above';
    below.textContent = 'below';
    document.body.prepend(above);
    document.body.append(below);
    return { box, above: above.firstChild!, below: below.firstChild! };
  };

  it('is the span between the ends', () => {
    const { box } = around();
    select(textIn(box, 0), 1, textIn(box, 2), 2);
    expect(selectedRowSpan(box, rows)).toEqual({
      from: { index: 0, col: 1 },
      to: { index: 2, col: 2 },
    });
  });

  it('is null with no selection', () => {
    const { box } = around();
    getSelection()!.removeAllRanges();
    expect(selectedRowSpan(box, rows)).toBeNull();
  });

  it('ends at the last character when the drag runs below the rows', () => {
    const { box, below } = around();
    select(textIn(box, 0), 1, below, 2);
    expect(selectedRowSpan(box, rows)!.to).toEqual({ index: 2, col: 5 });
  });

  it('ends at the first character when the drag runs above the rows, backwards too', () => {
    const { box, above } = around();
    select(textIn(box, 2), 2, above, 1);
    expect(selectedRowSpan(box, rows)).toEqual({
      from: { index: 0, col: 0 },
      to: { index: 2, col: 2 },
    });
  });

  it('is null when the selection began outside the rows', () => {
    const { box, above } = around();
    select(above, 0, textIn(box, 1), 1);
    expect(selectedRowSpan(box, rows)).toBeNull();
  });
});
