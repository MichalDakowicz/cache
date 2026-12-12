import { describe, expect, it } from 'vitest';
import {
  MAX_ASK_BODY,
  MAX_PARTIAL,
  MAX_QUESTION,
  MAX_RESEARCH_BODY,
  MAX_RESUME,
  bodyLimit,
  otherScope,
  parseNewRequest as parse,
  type AskRequest,
} from '../../../supabase/functions/ai/askRequest';
import * as lib from '../../../supabase/functions/ai/lib';
import { sseLine } from '../../../supabase/functions/ai/sse';

const parseNewRequest = (body: unknown) => parse(body, lib);
const base = { op: 'ask', mode: 'research', q: '  what is fake-term ' };
const source = (n: number, kind: string, over: Record<string, unknown> = {}) => ({
  n,
  kind,
  title: `Title ${n}`,
  host: kind === 'web' ? 'example.test' : '',
  text: `text ${n}`,
  ...over,
});
const resume = (over: Record<string, unknown> = {}) => ({
  model: 'fake-chat:latest',
  contextK: 8,
  think: 'low',
  sources: [source(1, 'note'), source(2, 'doc'), source(3, 'web')],
  history: [{ q: 'before', a: 'answer' }],
  context: null,
  ...over,
});

describe('research requests', () => {
  it('parses a plain research request with the web off', () => {
    expect(parseNewRequest(base)).toEqual({
      op: 'ask',
      mode: 'research',
      q: 'what is fake-term',
      history: [],
      model: null,
      contextK: null,
      think: 'off',
      about: null,
      chat: null,
      tools: [],
      approval: null,
      position: null,
      web: false,
      resume: null,
      partial: '',
    });
  });

  it('takes web only as a boolean and ignores it for ask and find', () => {
    expect(parseNewRequest({ ...base, web: true })).toMatchObject({ web: true });
    for (const web of ['yes', 1, {}]) expect(parseNewRequest({ ...base, web })).toBeNull();
    for (const mode of ['ask', 'find']) {
      const req = parseNewRequest({ ...base, mode, web: true, resume: resume() }) as AskRequest;
      expect(req).not.toHaveProperty('web');
      expect(req).not.toHaveProperty('resume');
    }
  });

  it('limits the body per mode', () => {
    const research = parseNewRequest(base) as AskRequest;
    const ask = parseNewRequest({ ...base, mode: 'ask' }) as AskRequest;
    expect(bodyLimit(research)).toBe(MAX_RESEARCH_BODY);
    expect(bodyLimit(ask)).toBe(MAX_ASK_BODY);
    // a continuation of non-Latin text: resume bytes, partial and question at three bytes a character
    expect(MAX_RESEARCH_BODY).toBeGreaterThanOrEqual(
      MAX_RESUME + 3 * MAX_PARTIAL + 3 * MAX_QUESTION + 4 * 1024,
    );
    expect(MAX_ASK_BODY).toBeGreaterThanOrEqual(128 * 1024);
  });
});

describe('resume', () => {
  it('accepts a resume with its partial answer and canonicalises the model', () => {
    const req = parseNewRequest({ ...base, resume: resume(), partial: '## Short' });
    expect(req).toMatchObject({
      mode: 'research',
      partial: '## Short',
      resume: { model: 'fake-chat', contextK: 8, think: 'low', context: null },
    });
    expect((req as { resume: { sources: unknown[] } }).resume.sources).toHaveLength(3);
  });

  it('keeps pasted context when it is a string', () => {
    const req = parseNewRequest({ ...base, resume: resume({ context: 'pasted' }) });
    expect(req).toMatchObject({ resume: { context: 'pasted' } });
  });

  it('rejects a bad partial', () => {
    expect(parseNewRequest({ ...base, resume: resume(), partial: 7 })).toBeNull();
    const long = 'x'.repeat(MAX_PARTIAL + 1);
    expect(parseNewRequest({ ...base, resume: resume(), partial: long })).toBeNull();
    expect(
      parseNewRequest({ ...base, resume: resume(), partial: 'x'.repeat(MAX_PARTIAL) }),
    ).not.toBeNull();
  });

  it('bounds the partial by its escaped bytes, so control characters cannot widen the body', () => {
    const control = ''.repeat(MAX_PARTIAL);
    expect(parseNewRequest({ ...base, resume: resume(), partial: control })).toBeNull();
    expect(
      parseNewRequest({ ...base, resume: resume(), partial: ''.repeat(5_000) }),
    ).not.toBeNull();
    expect(
      parseNewRequest({ ...base, resume: resume(), partial: 'あ'.repeat(MAX_PARTIAL) }),
    ).not.toBeNull();
  });

  it('rejects anything off in the resume', () => {
    const bad: Record<string, unknown>[] = [
      { model: 'bad name' },
      { model: 3 },
      { contextK: 7 },
      { think: 'maybe' },
      { sources: 'x' },
      { sources: Array.from({ length: 25 }, (_, i) => source(i + 1, 'note')) },
      { sources: [source(2, 'note')] },
      { sources: [source(1, 'note'), source(3, 'note')] },
      { sources: [source(1, 'video')] },
      { sources: [source(1, 'note', { title: 'x'.repeat(301) })] },
      { sources: [source(1, 'note', { text: 5 })] },
      { sources: [source(1, 'web', { host: '' })] },
      { sources: [source(1, 'note', { host: 'example.test' })] },
      { sources: [source(1, 'web', { host: 'h'.repeat(254) })] },
      { sources: [source(1, 'web'), source(2, 'note')] },
      { sources: [null] },
      { history: 'x' },
      { history: Array.from({ length: 7 }, () => ({ q: 'q', a: 'a' })) },
      { context: 4 },
      { context: 'x'.repeat(16001) },
    ];
    for (const over of bad) {
      expect(
        parseNewRequest({ ...base, resume: resume(over) }),
        JSON.stringify(over).slice(0, 60),
      ).toBeNull();
    }
    expect(parseNewRequest({ ...base, resume: 'x' })).toBeNull();
    expect(parseNewRequest({ ...base, resume: [] })).toBeNull();
  });

  it('rejects a resume over 160 KB in all', () => {
    const big = resume({ sources: [source(1, 'note', { text: 'x'.repeat(170 * 1024) })] });
    expect(parseNewRequest({ ...base, resume: big })).toBeNull();
    const fits = resume({ sources: [source(1, 'note', { text: 'x'.repeat(150 * 1024) })] });
    expect(parseNewRequest({ ...base, resume: fits })).not.toBeNull();
  });
});

describe('sseLine', () => {
  it('carries a continue event with its resume', () => {
    const line = sseLine({ t: 'continue', resume: resume() });
    expect(line.startsWith('data: {"t":"continue","resume":')).toBe(true);
    expect(line.endsWith('\n\n')).toBe(true);
  });
});

describe('the workspace of a continuation', () => {
  const W1 = '00000000-0000-4000-8000-000000000001';
  const W2 = '00000000-0000-4000-8000-000000000002';

  it('keeps the resume scope and refuses a request that names another', () => {
    expect(
      parseNewRequest({ ...base, workspace: W1, resume: resume({ workspace: W1 }) }),
    ).toMatchObject({ workspace: W1, resume: { workspace: W1 } });
    expect(
      parseNewRequest({ ...base, workspace: W2, resume: resume({ workspace: W1 }) }),
    ).toBeNull();
    expect(parseNewRequest({ ...base, resume: resume({ workspace: 'main' }) })).toBeNull();
  });

  it('lets a request without a scope go on (an approval carries none)', () => {
    expect(parseNewRequest({ ...base, resume: resume({ workspace: W1 }) })).not.toBeNull();
    expect(otherScope({ workspace: W1 }, {})).toBe(false);
    expect(otherScope(null, { workspace: W1 })).toBe(false);
    expect(otherScope({ workspace: W1 }, { workspace: W2 })).toBe(true);
  });
});
