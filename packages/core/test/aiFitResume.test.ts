import { describe, expect, it } from 'vitest';
import type { Resume } from '../../../supabase/functions/ai/askRequest';
import {
  MAX_PARTIAL,
  MAX_QUESTION,
  MAX_RESEARCH_BODY,
  MAX_RESUME,
  bodyLimit,
  parseNewRequest,
} from '../../../supabase/functions/ai/askRequest';
import {
  cut,
  fitPieces,
  fitResume,
  fitWeb,
  resumeBytes,
} from '../../../supabase/functions/ai/askText';
import type { PieceRow } from '../../../supabase/functions/ai/askText';
import * as lib from '../../../supabase/functions/ai/lib';

const resumeOf = (over: Partial<Resume> = {}): Resume => ({
  model: 'fake-chat',
  contextK: 8,
  think: 'off',
  sources: [{ n: 1, kind: 'note', title: 'T', host: '', text: 'text' }],
  history: [],
  context: null,
  ...over,
});
const ask = (resume: unknown) =>
  parseNewRequest({ op: 'ask', mode: 'research', q: 'q', resume }, lib);

describe('resume sizing', () => {
  it('parses a resume whose 400-character note title was cut to 300', () => {
    const title = 'x'.repeat(400);
    const source = { n: 1, kind: 'note' as const, title, host: '', text: 't' };
    expect(ask(resumeOf({ sources: [source] }))).toBeNull();
    expect(ask(resumeOf({ sources: [{ ...source, title: cut(title, 300) }] }))).not.toBeNull();
    expect(cut(`${'a'.repeat(299)}😀`, 300)).toBe('a'.repeat(299));
  });

  it('drops the oldest history, then the context, and refuses what still cannot fit', () => {
    const turn = (c: string) => ({ q: c, a: c.repeat(100) });
    const r = resumeOf({
      history: [turn('a'), turn('b'), turn('c')],
      context: 'ctx'.repeat(50),
    });
    const full = resumeBytes(r);
    const noOldest = fitResume(r, full - 1);
    expect(noOldest?.history.map((t) => t.q)).toEqual(['b', 'c']);
    expect(noOldest?.context).not.toBeNull();
    const noHistory = fitResume(r, resumeBytes({ ...r, history: [] }));
    expect(noHistory).toMatchObject({ history: [], context: r.context });
    const noContext = fitResume(r, resumeBytes({ ...r, history: [], context: null }));
    expect(noContext).toMatchObject({ history: [], context: null });
    expect(fitResume(r, 10)).toBeNull();
  });

  it('measures a CJK-heavy resume in bytes', () => {
    const text = '漢'.repeat(60_000);
    const r = resumeOf({ sources: [{ n: 1, kind: 'note', title: 'T', host: '', text }] });
    expect(JSON.stringify(r).length).toBeLessThan(MAX_RESUME);
    expect(resumeBytes(r)).toBeGreaterThan(MAX_RESUME);
    expect(fitResume(r, MAX_RESUME)).toBeNull();
    expect(ask(r)).toBeNull();
  });
});

describe('non-Latin research', () => {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  const kanji = (n: number) => '漢'.repeat(n);

  it('fits sources budgeted in bytes inside the resume, where a character budget would not', () => {
    const budget = 90_000;
    const notes: PieceRow[] = [1, 2, 3].map((n) => ({
      kind: 'note',
      id: `id${n}`,
      title: 'T',
      heading: '',
      content: kanji(40_000),
      chunk: 0,
      score: 1,
    }));
    const resumeFor = (list: typeof notes) =>
      resumeOf({
        sources: list.map((x, i) => ({
          n: i + 1,
          kind: 'note' as const,
          title: 'T',
          host: '',
          text: x.content,
        })),
      });
    expect(fitResume(resumeFor(fitPieces(notes, budget, (t) => t.length)), MAX_RESUME)).toBeNull();
    const fit = fitPieces(notes, budget, bytes);
    expect(fit.reduce((n, x) => n + bytes(x.content), 0)).toBeLessThanOrEqual(budget);
    expect(fitResume(resumeFor(fit), MAX_RESUME)).not.toBeNull();
    const pages = Array.from({ length: 8 }, () => ({ text: kanji(4000) }));
    const small = fitWeb(pages, 30_000, bytes);
    expect(small.reduce((n, x) => n + bytes(x.text) + 200, 0)).toBeLessThanOrEqual(30_000);
  });

  it('accepts a continuation of the largest non-Latin question, partial answer and resume', () => {
    const text = kanji(Math.floor((MAX_RESUME - 4000) / 3));
    const r = resumeOf({ sources: [{ n: 1, kind: 'note', title: 'T', host: '', text }] });
    expect(resumeBytes(r)).toBeLessThanOrEqual(MAX_RESUME);
    const body = {
      op: 'ask',
      mode: 'research',
      q: kanji(MAX_QUESTION),
      resume: r,
      partial: kanji(MAX_PARTIAL),
    };
    const parsed = parseNewRequest(body, lib);
    expect(parsed).not.toBeNull();
    expect(bytes(JSON.stringify(body))).toBeLessThanOrEqual(bodyLimit(parsed as never));
    expect(bodyLimit(parsed as never)).toBe(MAX_RESEARCH_BODY);
  });
});
