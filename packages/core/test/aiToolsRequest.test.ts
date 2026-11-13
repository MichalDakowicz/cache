import { describe, expect, it } from 'vitest';
import {
  MAX_ASK_BODY,
  MAX_RESEARCH_BODY,
  MAX_TOKEN,
  parseNewRequest,
  type AskRequest,
} from '../../../supabase/functions/ai/askRequest';
import * as lib from '../../../supabase/functions/ai/lib';

const parse = (body: unknown) => parseNewRequest(body, lib);
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const CHAT = '33333333-3333-4333-8333-333333333333';
const base = { op: 'ask', mode: 'ask', q: 'what is up' };

describe('tools in an ask request', () => {
  it('takes the chat, the servers with their tokens and a decision', () => {
    expect(
      parse({ ...base, chat: CHAT, position: 2, tools: [{ id: A, token: 'tok' }, { id: B }] }),
    ).toMatchObject({
      chat: CHAT,
      tools: [
        { id: A, token: 'tok' },
        { id: B, token: null },
      ],
      approval: null,
      position: 2,
    });
    expect(
      parse({
        op: 'ask',
        mode: 'research',
        q: 'x',
        chat: CHAT,
        approval: { id: A, allow: true },
        tools: [{ id: B }],
        position: 4,
      }),
    ).toMatchObject({
      mode: 'research',
      approval: { id: A, allow: true },
      tools: [{ id: B, token: null }],
      position: 4,
    });
  });

  it('needs the turn too: no position, no tools or decision', () => {
    expect(parse({ ...base, chat: CHAT, tools: [{ id: A }] })).toBeNull();
    expect(parse({ ...base, chat: CHAT, approval: { id: A, allow: true } })).toBeNull();
    expect(parse({ ...base, chat: CHAT, tools: [{ id: A }], position: 0 })).not.toBeNull();
    expect(parse({ ...base, chat: CHAT })).toMatchObject({ position: null });
  });

  it('needs a chat for servers or a decision', () => {
    expect(parse({ ...base, position: 1, tools: [{ id: A }] })).toBeNull();
    expect(parse({ ...base, position: 1, approval: { id: A, allow: false } })).toBeNull();
    expect(parse({ ...base, tools: [] })).toMatchObject({ chat: null, tools: [] });
  });

  it('rejects anything off', () => {
    const bad: Record<string, unknown>[] = [
      { chat: 'not a uuid' },
      { chat: CHAT, tools: 'x' },
      {
        chat: CHAT,
        tools: Array.from({ length: 9 }, (_, i) => ({ id: A.replace('1111', `000${i}`) })),
      },
      { chat: CHAT, tools: [{ id: 'nope' }] },
      { chat: CHAT, tools: [{ id: A, token: 5 }] },
      { chat: CHAT, tools: [{ id: A, token: 't'.repeat(MAX_TOKEN + 1) }] },
      { chat: CHAT, tools: [null] },
      { chat: CHAT, approval: { id: A } },
      { chat: CHAT, approval: { id: A, allow: 'yes' } },
      { chat: CHAT, approval: { id: 'x', allow: true } },
      { chat: CHAT, approval: 'allow' },
      { chat: CHAT, position: -1 },
      { chat: CHAT, position: 1.5 },
    ];
    for (const over of bad)
      expect(parse({ ...base, ...over }), JSON.stringify(over).slice(0, 50)).toBeNull();
  });

  it('keeps a server once, and an empty token counts as none', () => {
    const r = parse({
      ...base,
      chat: CHAT,
      position: 0,
      tools: [
        { id: A, token: '' },
        { id: A.toUpperCase(), token: 'x' },
      ],
    }) as AskRequest;
    expect(r.tools).toEqual([{ id: A, token: null }]);
  });

  it('ignores tools and decisions for Find', () => {
    const r = parse({
      ...base,
      mode: 'find',
      chat: CHAT,
      tools: [{ id: A }],
      approval: { id: A, allow: true },
    }) as AskRequest;
    expect(r).toMatchObject({ mode: 'find', tools: [], approval: null });
  });

  it('fits eight servers with full-size tokens in the body limits', () => {
    const tools = Array.from({ length: 8 }, (_, i) => ({
      id: A.replace('1111', `100${i}`),
      token: 'é'.repeat(MAX_TOKEN),
    }));
    const body = {
      ...base,
      chat: CHAT,
      position: 0,
      tools,
      history: Array(6).fill({ q: 'q'.repeat(4000), a: 'a'.repeat(8000) }),
      about: { text: 't'.repeat(16000) },
    };
    expect(parse(body)).not.toBeNull();
    expect(new TextEncoder().encode(JSON.stringify(body)).length).toBeLessThan(MAX_ASK_BODY);
    expect(MAX_RESEARCH_BODY).toBeGreaterThan(MAX_ASK_BODY);
  });
});

describe('the research resume with tool results', () => {
  const source = (n: number, kind: string, over: Record<string, unknown> = {}) => ({
    n,
    kind,
    title: kind === 'tool' ? 'home.read' : `T${n}`,
    host: kind === 'web' ? 'example.test' : '',
    text: 'text',
    ...over,
  });
  const resume = (sources: unknown[]) => ({
    model: 'm',
    contextK: 8,
    think: 'off',
    sources,
    history: [],
  });
  const research = (sources: unknown[]) =>
    parse({ op: 'ask', mode: 'research', q: 'x', resume: resume(sources), partial: '## a' });

  it('takes tool sources after the notes and the web', () => {
    const r = research([
      source(1, 'note'),
      source(2, 'web'),
      source(3, 'tool'),
      source(4, 'tool'),
    ]) as { resume: { sources: { kind: string }[] } };
    expect(r.resume.sources.map((s) => s.kind)).toEqual(['note', 'web', 'tool', 'tool']);
    expect(research([source(1, 'tool')])).not.toBeNull();
  });

  it('refuses a tool source before a note or a page, one with a host, and more than 24 sources', () => {
    expect(research([source(1, 'tool'), source(2, 'note')])).toBeNull();
    expect(research([source(1, 'tool'), source(2, 'web')])).toBeNull();
    expect(research([source(1, 'tool', { host: 'example.test' })])).toBeNull();
    expect(research(Array.from({ length: 24 }, (_, i) => source(i + 1, 'note')))).not.toBeNull();
    expect(research(Array.from({ length: 25 }, (_, i) => source(i + 1, 'note')))).toBeNull();
  });
});

describe('the mcp_tools op', () => {
  it('probes an address or a saved server, with an optional token', () => {
    expect(parse({ op: 'mcp_tools', url: 'http://192.168.100.6:8931/mcp', token: 't' })).toEqual({
      op: 'mcp_tools',
      url: 'http://192.168.100.6:8931/mcp',
      id: null,
      token: 't',
    });
    expect(parse({ op: 'mcp_tools', id: A.toUpperCase() })).toEqual({
      op: 'mcp_tools',
      url: null,
      id: A,
      token: null,
    });
  });

  it('needs exactly one of them and a sane address', () => {
    for (const body of [
      { op: 'mcp_tools' },
      { op: 'mcp_tools', url: 'http://x.test/', id: A },
      { op: 'mcp_tools', url: 'ftp://x.test/' },
      { op: 'mcp_tools', url: 'x'.repeat(2049) },
      { op: 'mcp_tools', url: 5 },
      { op: 'mcp_tools', id: 'nope' },
      { op: 'mcp_tools', id: A, token: 5 },
      { op: 'mcp_tools', id: A, token: 't'.repeat(MAX_TOKEN + 1) },
    ]) {
      expect(parse(body), JSON.stringify(body).slice(0, 50)).toBeNull();
    }
  });
});
