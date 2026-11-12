import { describe, expect, it } from 'vitest';
import { SseParser } from '../src/ai/sse';

const STREAM =
  ': ping\n\ndata: {"t":"searched","total":3}\n\ndata: {"t":"token","d":"héllo"}\r\n\r\n' +
  'data: line one\ndata: line two\n\ndata:no space\n\nevent: x\nid: 4\nretry: 9\n\ndata\n\n' +
  'data: {"t":"done"}\r\n\r\n';

const WHOLE = [
  '{"t":"searched","total":3}',
  '{"t":"token","d":"héllo"}',
  'line one\nline two',
  'no space',
  '',
  '{"t":"done"}',
];

describe('SseParser', () => {
  it('reads a whole stream', () => {
    const all = new SseParser().push(STREAM);
    expect(all).toEqual(WHOLE);
  });

  it('gives the same events when split at every offset', () => {
    for (let i = 0; i <= STREAM.length; i++) {
      const p = new SseParser();
      const got = [...p.push(STREAM.slice(0, i)), ...p.push(STREAM.slice(i))];
      expect(got, `split at ${i}`).toEqual(WHOLE);
    }
  });

  it('gives the same events one character at a time', () => {
    const p = new SseParser();
    const got = [...STREAM].flatMap((c) => p.push(c));
    expect(got).toEqual(WHOLE);
  });

  it('holds an event that has not ended and drops comments', () => {
    const p = new SseParser();
    expect(p.push(': ping\n\ndata: {"t":"to')).toEqual([]);
    expect(p.push('ken"}\n')).toEqual([]);
    expect(p.push('\n')).toEqual(['{"t":"token"}']);
  });
});
