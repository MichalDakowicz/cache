import { describe, expect, it } from 'vitest';
import * as parse from '../../../supabase/functions/ai/mcpParse';

const body = (text: string) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new TextEncoder().encode(text));
      c.close();
    },
  });
const events = async (text: string) => {
  const out = [];
  for await (const e of parse.readSse(body(text))) out.push(e);
  return out;
};

describe('server-sent events', () => {
  it('reads events with CRLF, LF and CR line ends, comments and multi-line data', async () => {
    expect(
      await events('event: message\r\ndata: {"a":1}\r\n\r\n: ping\n\ndata: x\ndata: y\n\n'),
    ).toEqual([
      { event: 'message', data: '{"a":1}' },
      { event: 'message', data: 'x\ny' },
    ]);
    expect(await events('event: endpoint\rdata: /m?s=1\r\r')).toEqual([
      { event: 'endpoint', data: '/m?s=1' },
    ]);
  });

  it('reads an event that is split across chunks and one without a closing blank line', async () => {
    const parts = ['event: mess', 'age\ndata: {"id"', ':1}\n', '\ndata: tail'];
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (const p of parts) c.enqueue(new TextEncoder().encode(p));
        c.close();
      },
    });
    const out = [];
    for await (const e of parse.readSse(stream)) out.push(e);
    expect(out).toEqual([
      { event: 'message', data: '{"id":1}' },
      { event: 'message', data: 'tail' },
    ]);
  });
});

describe('JSON-RPC answers', () => {
  it('finds the answer with the matching id, in a message or a batch', () => {
    expect(parse.answerFor({ jsonrpc: '2.0', id: 2, result: { a: 1 } }, 2)).toEqual({
      result: { a: 1 },
    });
    expect(parse.answerFor({ jsonrpc: '2.0', id: 3, result: {} }, 2)).toBeNull();
    expect(
      parse.answerFor(
        [
          { id: 1, result: 'a' },
          { id: 2, result: 'b' },
        ],
        2,
      ),
    ).toEqual({ result: 'b' });
    expect(parse.answerFor({ id: 2, error: { code: -1, message: 'nope' } }, 2)).toEqual({
      error: 'nope',
    });
    expect(parse.answerFor({ method: 'notifications/progress' }, 2)).toBeNull();
    expect(parse.answerFor('x', 2)).toBeNull();
  });
});

describe('tool lists and results', () => {
  it('shapes a list: description cut, read-only hint, big schemas dropped, duplicates ignored', () => {
    const tools = parse.shapeTools({
      tools: [
        {
          name: 'read',
          description: 'd'.repeat(500),
          annotations: { readOnlyHint: true },
          inputSchema: { type: 'object' },
        },
        {
          name: 'write',
          inputSchema: { type: 'object', properties: { x: { description: 'x'.repeat(3000) } } },
        },
        { name: 'read' },
        { name: '' },
        { description: 'no name' },
        'junk',
      ],
    });
    expect(tools.map((t) => t.name)).toEqual(['read', 'write']);
    expect(tools[0]).toMatchObject({ readOnly: true, schema: { type: 'object' } });
    expect(tools[0]!.description).toHaveLength(300);
    expect(tools[1]).toMatchObject({
      readOnly: false,
      description: '',
      schema: { type: 'object' },
    });
    expect(tools[1]!.schema).toEqual({ type: 'object' });
  });

  it('keeps at most 200 tools', () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ name: `t${i}` }));
    expect(parse.shapeTools({ tools: many })).toHaveLength(200);
  });

  it('joins text parts, marks other parts and flags errors', () => {
    expect(
      parse.resultText({
        content: [
          { type: 'text', text: 'one' },
          { type: 'image', data: 'xx', mimeType: 'image/png' },
          { type: 'audio', data: 'xx' },
          { type: 'resource', resource: { uri: 'file:///x', text: 'secret' } },
          { type: 'text', text: 'two' },
        ],
      }),
    ).toEqual({ text: 'one\n[image]\n[audio]\n[resource]\ntwo', isError: false });
    expect(parse.resultText({ content: [{ type: 'text', text: 'bad' }], isError: true })).toEqual({
      text: 'bad',
      isError: true,
    });
    expect(parse.resultText({ structuredContent: { n: 1 } }).text).toBe('{"n":1}');
    expect(parse.resultText(null)).toEqual({ text: '', isError: false });
  });

  it('clips a result to 4,000 characters without splitting a surrogate pair', () => {
    const out = parse.resultText({
      content: [{ type: 'text', text: 'a'.repeat(3999) + '😀' + 'b' }],
    });
    expect(out.text).toBe('a'.repeat(3999));
    expect(
      parse.resultText({ content: [{ type: 'text', text: 'a'.repeat(9000) }] }).text,
    ).toHaveLength(4000);
  });

  it('summarises with the first non-empty line, 80 characters at most', () => {
    expect(parse.summaryOf('\n  \n  hello there \nsecond')).toBe('hello there');
    const long = parse.summaryOf('x'.repeat(200));
    expect(long).toHaveLength(80);
    expect(long.endsWith('…')).toBe(true);
    expect(parse.summaryOf('x'.repeat(80))).toBe('x'.repeat(80));
    expect(parse.summaryOf('')).toBe('');
  });

  it('collapses whitespace and skips lines that are only punctuation', () => {
    expect(parse.summaryOf('Filesystem         Size  Used Avail Use% Mounted on\n/dev/sda')).toBe(
      'Filesystem Size Used Avail Use% Mounted on',
    );
    expect(parse.summaryOf('{\n  "status": "ok",\n  "n": 1\n}')).toBe('status: "ok"');
    expect(parse.summaryOf('[\n  {\n    "items": [\n')).toBe('items:');
    expect(parse.summaryOf('{\n}\n,')).toBe('{ } ,');
  });
});
