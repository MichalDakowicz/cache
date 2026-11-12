import { describe, expect, it } from 'vitest';
import {
  citedNumbers,
  firstAnswerLine,
  keepKnownMarkers,
  listedSources,
  markerNumbers,
  stripMarkers,
  turnToClipboard,
  turnToMarkdown,
} from '../src/ai/format';
import type { AnySource, Source } from '../src/ai/types';

const src = (n: number, title: string): Source => ({
  n,
  kind: 'note',
  id: `id${n}`,
  title,
  heading: '',
  snippet: '',
  line: null,
});

const turn = {
  question: 'Where is the router login?',
  answer: 'It is on the **fridge** [1]. Also in the wiki [1][2] and [1, 2].',
  sources: [src(1, 'Home network'), src(2, 'Wiki [old]')],
};
const all = { title: true, answer: true, markers: true, sources: true };

describe('stripMarkers', () => {
  it('removes [n], [n][m] and [n, m] with the space before them', () => {
    expect(stripMarkers(turn.answer)).toBe('It is on the **fridge**. Also in the wiki and.');
    expect(stripMarkers('a [1-3] b')).toBe('a b');
  });
  it('keeps links and other brackets', () => {
    expect(stripMarkers('see [1](https://x.dev) and [note]')).toBe(
      'see [1](https://x.dev) and [note]',
    );
  });
});

describe('firstAnswerLine', () => {
  it('is the first line with words, as plain text', () => {
    expect(firstAnswerLine('\n\n## **Router** login [1]\nrest')).toBe('Router login');
    expect(firstAnswerLine('- a [link](http://x) here')).toBe('a link here');
    expect(firstAnswerLine('  \n')).toBe('');
  });
  it('reads only the start of a very long line', () => {
    const long = '*'.repeat(200000);
    const start = Date.now();
    expect(firstAnswerLine(long).length).toBeLessThanOrEqual(400);
    expect(Date.now() - start).toBeLessThan(500);
    expect(firstAnswerLine('a'.repeat(1000))).toHaveLength(400);
  });
  it('strips emphasis at word edges only', () => {
    expect(firstAnswerLine('snake__case__name tools')).toBe('snake__case__name tools');
    expect(firstAnswerLine('**bold** and _it_ and `code`')).toBe('bold and it and code');
    expect(firstAnswerLine('2*3*4')).toBe('2*3*4');
    expect(firstAnswerLine('~~old~~ news')).toBe('old news');
  });
});

describe('turnToMarkdown', () => {
  it('writes the title, answer and a wikilink Sources list', () => {
    expect(turnToMarkdown(turn, all)).toEqual({
      title: 'Where is the router login?',
      body: `${turn.answer}\n\n## Sources\n- [1] [[Home network]]\n- [2] [[Wiki old]]`,
    });
  });
  it('without a title the question stays out', () => {
    const r = turnToMarkdown(turn, { ...all, title: false });
    expect(r.title).toBe('');
    expect(r.body).not.toContain('router login?');
  });
  it('without markers drops [n] from the answer and from the list', () => {
    const r = turnToMarkdown(turn, { ...all, markers: false });
    expect(r.body).toBe(
      'It is on the **fridge**. Also in the wiki and.\n\n## Sources\n- [[Home network]]\n- [[Wiki old]]',
    );
  });
  it('leaves out the answer and the sources when switched off', () => {
    expect(turnToMarkdown(turn, { ...all, sources: false }).body).toBe(turn.answer);
    expect(turnToMarkdown(turn, { ...all, answer: false }).body).toBe(
      '## Sources\n- [1] [[Home network]]\n- [2] [[Wiki old]]',
    );
    expect(turnToMarkdown({ ...turn, sources: [] }, all).body).toBe(stripMarkers(turn.answer));
  });
});

describe('turnToClipboard', () => {
  it('is the answer, a blank line, Sources and numbered titles', () => {
    expect(turnToClipboard(turn)).toBe(
      `${turn.answer}\n\nSources\n[1] Home network\n[2] Wiki [old]`,
    );
  });
  it('drops markers that name no source and keeps the known ones of a group', () => {
    const t = { answer: 'A [8] b [8, 1] c [1][9] d [8, 7].', sources: [src(1, 'One')] };
    const expected = 'A b [1] c [1] d.\n\nSources\n[1] One';
    expect(turnToClipboard(t)).toBe(expected);
    expect(turnToMarkdown({ ...t, question: 'q' }, all).body.startsWith('A b [1] c [1] d.')).toBe(
      true,
    );
    expect(turnToClipboard({ answer: 'Hi [1].', sources: [] })).toBe('Hi.');
  });
  it('is only the answer without sources', () => {
    expect(turnToClipboard({ answer: ' Hi \n', sources: [] })).toBe('Hi');
  });
});

describe('research turns list only the cited notes', () => {
  const web = (n: number): AnySource => ({
    n,
    kind: 'web',
    title: 'Page',
    host: 'example.test',
    url: 'https://example.test/p',
    snippet: '',
  });
  const sources = [src(1, 'One'), src(2, 'Two'), src(3, 'Three'), web(4)];
  const research = { answer: 'A [2, 3] and `[1]` and [9].', sources, mode: 'research' as const };

  it('counts combined markers, known numbers only, and ignores code spans', () => {
    expect([...citedNumbers(research.answer, sources)]).toEqual([2, 3]);
  });
  it('keeps every web page and the cited notes, numbers unchanged', () => {
    expect(listedSources(research).map((s) => s.n)).toEqual([2, 3, 4]);
    expect(listedSources({ ...research, answer: 'Nothing cited.' }).map((s) => s.n)).toEqual([4]);
  });
  it('lists every source for Ask', () => {
    expect(listedSources({ ...research, mode: 'ask' })).toHaveLength(4);
    expect(listedSources({ answer: research.answer, sources })).toHaveLength(4);
  });
  it('applies to Save and Copy', () => {
    const r = turnToMarkdown({ ...research, question: 'q' }, all).body;
    expect(r).toContain('- [2] [[Two]]');
    expect(r).not.toContain('[[One]]');
    const c = turnToClipboard(research);
    expect(c).toContain('[3] Three');
    expect(c).not.toContain('One');
    expect(turnToClipboard({ ...research, answer: 'x', sources: [src(1, 'One')] })).toBe('x');
  });
});

describe('range citations', () => {
  const three = [src(1, 'A'), src(2, 'B'), src(3, 'C')];
  it('reads [1-3] as 1, 2 and 3, and caps a huge range', () => {
    expect(markerNumbers('1-3')).toEqual([1, 2, 3]);
    expect(markerNumbers('1–2, 5')).toEqual([1, 2, 5]);
    expect(markerNumbers('3-1')).toEqual([3]);
    expect(markerNumbers('1-999')).toHaveLength(16);
  });
  it('counts the notes of a range as cited, known numbers only', () => {
    expect([...citedNumbers('Both [1-3]; also [9-10].', [src(1, 'A'), src(3, 'C')])]).toEqual([
      1, 3,
    ]);
  });
  it('keeps the known numbers of a range as a list, in saved and copied text', () => {
    expect(keepKnownMarkers('x [1-3] y [2-9]', [src(1, 'A'), src(3, 'C'), src(2, 'B')])).toBe(
      'x [1, 2, 3] y [2, 3]',
    );
    expect(keepKnownMarkers('x [7-9]', three)).toBe('x [7-9]');
    expect(keepKnownMarkers('x [7] y [8, 7] z [2, 9]', three)).toBe('x y z [2]');
    expect(keepKnownMarkers('in [0-9] and x in [0-1]', [src(20, 'Z')])).toBe(
      'in [0-9] and x in [0-1]',
    );
    const sources = [src(1, 'A'), src(2, 'B'), src(3, 'C')];
    expect(
      turnToMarkdown({ question: 'q', answer: 'a [1-2]', sources, mode: 'research' }, all).body,
    ).toBe('a [1, 2]\n\n## Sources\n- [1] [[A]]\n- [2] [[B]]');
  });
  it('does not read a marker inside a code span that runs over two lines', () => {
    expect([...citedNumbers('use `a\n[1]` then [2]', three)]).toEqual([2]);
    expect([...citedNumbers('use `a\n\n[1]` then', three)]).toEqual([1]);
  });
});

describe('huge bracketed numbers', () => {
  it('never hang and are not read as sources', { timeout: 2000 }, () => {
    const three = [src(1, 'A'), src(2, 'B'), src(3, 'C')];
    const big = '99999999999999999999';
    expect(markerNumbers(big)).toEqual([]);
    expect(markerNumbers(`1-${big}`)).toEqual([]);
    expect(markerNumbers('999-1000')).toEqual([]);
    expect(keepKnownMarkers(`a [${big}] b [1-${big}] c [999-1000]`, three)).toBe(
      `a [${big}] b [1-${big}] c [999-1000]`,
    );
    expect(citedNumbers(`a [${big}] [1-${big}] [999-1000]`, three).size).toBe(0);
  });
});
