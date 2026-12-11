// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { spanText } from './docSpan';
import { selectedSpan, spotOf } from './docSpanDom';
import { InlineText } from './InlineText';

/** The doc as it is shown: one block per line, built by the real inline renderer. */
function show(lines: string[], marker = 0): HTMLElement {
  const prose = document.createElement('div');
  prose.innerHTML = lines
    .map(
      (text, i) =>
        `<div class="ln" data-row="${i}"><span class="txt">${renderToStaticMarkup(
          createElement(InlineText, { text, from: marker }),
        )}</span></div>`,
    )
    .join('');
  document.body.replaceChildren(prose);
  return prose;
}

const textIn = (prose: HTMLElement, row: number, find: string): Text => {
  const walker = document.createTreeWalker(prose.children[row]!, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.textContent === find) return n as Text;
  }
  throw new Error(`no "${find}" on row ${row}`);
};

const select = (a: Node, ao: number, b: Node, bo: number) =>
  getSelection()!.setBaseAndExtent(a, ao, b, bo);

afterEach(() => document.body.replaceChildren());

describe('shown text to raw columns', () => {
  const lines = ['a **bold** b', 'second'];

  it('maps the inside of a token without its delimiters', () => {
    const prose = show(lines);
    const bold = textIn(prose, 0, 'bold');
    select(bold, 1, bold, 3);
    expect(selectedSpan(prose, lines)).toEqual({
      from: { row: 0, col: 5 },
      to: { row: 0, col: 7 },
    });
  });

  it('takes the closing delimiter when the selection ends at the end of a token', () => {
    const prose = show(lines);
    select(textIn(prose, 0, 'a '), 0, textIn(prose, 1, 'second'), 3);
    const end = selectedSpan(prose, lines)!;
    select(textIn(prose, 0, 'a '), 0, textIn(prose, 0, 'bold'), 4);
    const span = selectedSpan(prose, lines)!;
    expect(spanText(lines, span)).toBe('a **bold**');
    expect(spanText(lines, end)).toBe('a **bold** b\nsec');
  });

  it('takes the opening delimiter when the selection starts at the start of a token', () => {
    const prose = show(lines);
    select(textIn(prose, 0, 'bold'), 0, textIn(prose, 1, 'second'), 2);
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('**bold** b\nse');
  });

  it('starts past a token when the selection starts at its end, and ends before it at its start', () => {
    const prose = show(lines);
    const bold = textIn(prose, 0, 'bold');
    select(bold, 4, textIn(prose, 1, 'second'), 1);
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe(' b\ns');
    select(textIn(prose, 0, 'a '), 1, bold, 0);
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe(' ');
  });

  it('takes every delimiter of nested tokens that the selection covers from edge to edge', () => {
    const nested = ['**~~x~~** y', 'z'];
    const prose = show(nested);
    const x = textIn(prose, 0, 'x');
    select(x, 0, x, 1);
    expect(spanText(nested, selectedSpan(prose, nested)!)).toBe('**~~x~~**');
  });

  it('keeps to the shown text when a selection takes only part of a token', () => {
    const prose = show(lines);
    const bold = textIn(prose, 0, 'bold');
    const next = textIn(prose, 1, 'second');
    select(bold, 0, bold, 2); // a prefix: no closing delimiter
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('bo');
    select(bold, 2, bold, 4); // a suffix: no opening delimiter
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('ld');
    select(bold, 0, bold, 4); // the whole token
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('**bold**');
    select(bold, 0, next, 2); // starts at the token and runs on over rows: whole, opener in
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('**bold** b\nse');
    select(bold, 2, next, 2); // starts mid-token on one row and ends on another
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('ld** b\nse');
    select(textIn(prose, 0, 'a '), 0, bold, 2); // ends mid-token
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('a **bo');
  });

  it('keeps nested tokens to what the selection takes whole', () => {
    const nested = ['**~~xy~~** z', 'q'];
    const prose = show(nested);
    const xy = textIn(prose, 0, 'xy');
    select(xy, 0, xy, 1);
    expect(spanText(nested, selectedSpan(prose, nested)!)).toBe('x');
    select(xy, 1, xy, 2);
    expect(spanText(nested, selectedSpan(prose, nested)!)).toBe('y');
    select(xy, 0, xy, 2);
    expect(spanText(nested, selectedSpan(prose, nested)!)).toBe('**~~xy~~**');
  });

  it('copies part of a link text without the link syntax, and all of it with', () => {
    const link = ['[hello world](https://example.com) end', 'z'];
    const prose = show(link);
    const text = textIn(prose, 0, 'hello world');
    select(text, 6, text, 11);
    expect(spanText(link, selectedSpan(prose, link)!)).toBe('world');
    select(text, 0, text, 5);
    expect(spanText(link, selectedSpan(prose, link)!)).toBe('hello');
    select(text, 0, text, 11);
    expect(spanText(link, selectedSpan(prose, link)!)).toBe('[hello world](https://example.com)');
    select(text, 6, textIn(prose, 1, 'z'), 1);
    expect(spanText(link, selectedSpan(prose, link)!)).toBe('world](https://example.com) end\nz');
  });

  it('keeps partial token delimiters out when a boundary is anchored at a piece edge', () => {
    const link = ['see [hello world](https://example.com) end', 'z'];
    const prose = show(link);
    const see = textIn(prose, 0, 'see ');
    const text = textIn(prose, 0, 'hello world');
    select(see, see.length, text, 6); // start anchored at the end of the previous piece
    expect(spanText(link, selectedSpan(prose, link)!)).toBe('hello ');
    select(see, see.length, text, 11); // the whole token: opener in
    expect(spanText(link, selectedSpan(prose, link)!)).toBe('[hello world](https://example.com)');
    select(see, 1, text, 11);
    expect(spanText(link, selectedSpan(prose, link)!)).toBe('ee [hello world](https://example.com)');

    const bold = ['a **bold** b', 'second'];
    const p2 = show(bold);
    const b = textIn(p2, 0, 'bold');
    const tail = textIn(p2, 0, ' b');
    select(b, 2, tail, 0); // end anchored at the start of the next piece
    expect(spanText(bold, selectedSpan(p2, bold)!)).toBe('ld');
    select(b, 0, tail, 0);
    expect(spanText(bold, selectedSpan(p2, bold)!)).toBe('**bold**');
    select(textIn(p2, 0, 'a '), 2, b, 2); // start at the edge, end inside the token
    expect(spanText(bold, selectedSpan(p2, bold)!)).toBe('bo');
  });

  it('takes the syntax of code, links and wikilinks at their edges', () => {
    const rich = ['`c` [t](http://u.io) [[note]] tail', 'z'];
    const prose = show(rich);
    for (const [shown, raw] of [
      ['c', '`c`'],
      ['t', '[t](http://u.io)'],
      ['note', '[[note]]'],
    ] as const) {
      const node = textIn(prose, 0, shown);
      select(node, 0, node, node.length);
      expect(spanText(rich, selectedSpan(prose, rich)!)).toBe(raw);
    }
  });

  it('maps a position between pieces, not inside a text node', () => {
    const prose = show(lines);
    const txt = prose.children[0]!.querySelector('.txt')!;
    // after <strong>, before the last piece
    select(textIn(prose, 0, 'a '), 0, txt, 2);
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('a **bold**');
    select(txt, 1, textIn(prose, 1, 'second'), 6);
    expect(spanText(lines, selectedSpan(prose, lines)!)).toBe('**bold** b\nsecond');
  });

  it('maps columns after a list marker', () => {
    const list = ['- foo **b**', '- xyz'];
    const prose = show(list, 2);
    const foo = textIn(prose, 0, 'foo ');
    select(foo, 1, textIn(prose, 1, 'xyz'), 1);
    expect(selectedSpan(prose, list)).toEqual({ from: { row: 0, col: 3 }, to: { row: 1, col: 3 } });
  });
});

describe('block markers', () => {
  it('copies the marker when the selection starts at the start of the shown text', () => {
    const doc = ['## The Obvious Series', '', '- **The Wire** x'];
    const prose = show(doc);
    for (const [row, marker] of [[0, 3], [2, 2]] as const) {
      const txt = prose.children[row]!.querySelector('.txt')!;
      txt.innerHTML = renderToStaticMarkup(createElement(InlineText, { text: doc[row]!, from: marker }));
    }
    select(textIn(prose, 0, 'The Obvious Series'), 0, textIn(prose, 2, ' x'), 2);
    expect(spanText(doc, selectedSpan(prose, doc)!)).toBe('## The Obvious Series\n\n- **The Wire** x');
  });

  it('keeps a part of one row on the shown text', () => {
    const doc = ['## Alpha Beta'];
    const prose = show(doc, 3);
    const t = textIn(prose, 0, 'Alpha Beta');
    select(t, 0, t, 5);
    expect(selectedSpan(prose, doc)).toEqual({ from: { row: 0, col: 3 }, to: { row: 0, col: 8 } });
    select(t, 0, t, 10);
    expect(selectedSpan(prose, doc)!.from.col).toBe(0);
  });

  it('keeps the raw anchor column of a drag that began in the editor', () => {
    const doc = ['- one', '- two'];
    const prose = show(doc, 2);
    select(textIn(prose, 0, 'one'), 0, textIn(prose, 1, 'two'), 2);
    expect(selectedSpan(prose, doc, { row: 0, col: 2 })!.from).toEqual({ row: 0, col: 2 });
    expect(selectedSpan(prose, doc)!.from).toEqual({ row: 0, col: 0 });
  });
});

describe('a table counts whole', () => {
  const lines = ['x', '|a|', '|-|', '|b|', 'y'];
  const withTable = () => {
    const prose = show(lines);
    const tbl = document.createElement('div');
    tbl.className = 'tbl';
    tbl.dataset.row = '1';
    tbl.innerHTML = '<table><tbody><tr><td>a</td></tr><tr><td>b</td></tr></tbody></table>';
    prose.children[1]!.replaceWith(tbl);
    prose.children[2]!.remove();
    prose.children[2]!.remove();
    return { prose, cell: tbl.querySelector('td')! };
  };

  it('starts before it and ends after it', () => {
    const { prose, cell } = withTable();
    expect(spotOf(prose, lines, cell.firstChild!, 1, 'start')).toEqual({ row: 1, col: 0 });
    expect(spotOf(prose, lines, cell.firstChild!, 0, 'end')).toEqual({ row: 3, col: 3 });
  });
});

describe('a drag that runs past the doc', () => {
  const lines = ['one', 'two', 'three'];
  const around = () => {
    const prose = show(lines);
    const before = document.createElement('p');
    const after = document.createElement('p');
    before.textContent = 'above';
    after.textContent = 'below';
    document.body.prepend(before);
    document.body.append(after);
    return { prose, before: before.firstChild!, after: after.firstChild! };
  };

  it('ends at the last character below the doc', () => {
    const { prose, after } = around();
    select(textIn(prose, 0, 'one'), 1, after, 2);
    expect(selectedSpan(prose, lines)).toEqual({
      from: { row: 0, col: 1 },
      to: { row: 2, col: 5 },
    });
  });

  it('ends at the first character above the doc, whichever way it ran', () => {
    const { prose, before } = around();
    select(textIn(prose, 2, 'three'), 2, before, 1);
    expect(selectedSpan(prose, lines)).toEqual({
      from: { row: 0, col: 0 },
      to: { row: 2, col: 2 },
    });
  });

  it('clamps a position on an ancestor of the doc', () => {
    const { prose } = around();
    select(textIn(prose, 1, 'two'), 0, document.body, document.body.childNodes.length);
    expect(selectedSpan(prose, lines)!.to).toEqual({ row: 2, col: 5 });
  });

  it('is nothing when the selection began outside the doc', () => {
    const { prose, before } = around();
    select(before, 0, textIn(prose, 1, 'two'), 1);
    expect(selectedSpan(prose, lines)).toBeNull();
  });
});
