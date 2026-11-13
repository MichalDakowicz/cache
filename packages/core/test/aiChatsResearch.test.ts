import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = [string, ...unknown[]];
let log: Call[];
let result: { data: unknown; error: unknown };

const builder = (table: string): unknown => {
  const proxy: unknown = new Proxy(() => undefined, {
    get(_t, method: string) {
      if (method === 'then') return (resolve: (v: unknown) => void) => resolve(result);
      return (...args: unknown[]) => {
        log.push([`${table}.${method}`, ...args]);
        return proxy;
      };
    },
  });
  return proxy;
};

vi.mock('../src/auth', () => ({ getClient: () => ({ from: builder }) }));

const { createChat, getChat, listChats, saveTurn, setChatWeb } = await import('../src/ai/chats');
const { firstAnswerLine, turnToClipboard, turnToMarkdown } = await import('../src/ai/format');

const chatRow = {
  id: 'c1',
  title: 'Router',
  model: null,
  context_k: null,
  think: null,
  web: true,
  created_at: 'c',
  updated_at: 'u',
};
const web = (over: Record<string, unknown> = {}) => ({
  n: 2,
  kind: 'web',
  url: 'https://example.test/a',
  host: 'example.test',
  title: 'Page',
  snippet: 'snip',
  ...over,
});
const note = { n: 1, kind: 'note', id: 'x', title: 'N', heading: '', snippet: '', line: null };
const steps = {
  queries: ['one', 'two'],
  tried: 3,
  announced: 3,
  read: 2,
  reported: true,
  hosts: ['example.test'],
  webOff: false,
  searchFailed: false,
};

beforeEach(() => {
  log = [];
  result = { data: null, error: null };
});

describe('research turns in the database', () => {
  it('reads mode, steps and the chat web switch', async () => {
    const turn = {
      id: 't1',
      position: 0,
      question: 'q',
      answer: 'a',
      sources: [note, web()],
      state: 'done',
      from_notes: true,
      model: null,
      mode: 'research',
      research: steps,
      created_at: 't',
    };
    const seq = [chatRow, [turn, { ...turn, id: 't2', mode: null, research: 'junk' }]];
    result = {
      get data() {
        return seq.shift();
      },
      error: null,
    };
    const chat = await getChat('c1');
    expect(chat).toMatchObject({ web: true });
    expect(chat?.turns[0]).toMatchObject({ mode: 'research', research: steps });
    expect(chat?.turns[0]?.sources).toEqual([note, web()]);
    expect(chat?.turns[1]).toMatchObject({ mode: 'ask', research: null });
  });

  it('drops web sources whose address is not http or https, and junk entries', async () => {
    const turn = {
      id: 't1',
      position: 0,
      question: 'q',
      answer: 'a',
      sources: [
        web({ n: 1, url: 'javascript:alert(1)' }),
        web({ n: 2, url: 'data:text/html,x' }),
        web({ n: 3, url: 'not a url' }),
        web({ n: 4, url: 'https://example.test/ok' }),
        web({ n: 5, title: 7 }),
        { kind: 'video', n: 6 },
        null,
        'x',
      ],
      state: 'done',
      from_notes: true,
      model: null,
      mode: 'research',
      research: null,
      created_at: 't',
    };
    const seq = [chatRow, [turn]];
    result = {
      get data() {
        return seq.shift();
      },
      error: null,
    };
    const chat = await getChat('c1');
    expect(chat?.turns[0]?.sources.map((s) => s.n)).toEqual([4]);
  });

  it('writes mode and steps with the turn and the web switch with the chat', async () => {
    result = { data: chatRow, error: null };
    await createChat({ title: 'Router', web: true });
    expect(log[0]?.[1]).toMatchObject({ web: true });
    log = [];
    result = { data: { id: 't', position: 0, mode: 'research' }, error: null };
    await saveTurn('c1', 0, {
      question: 'q',
      answer: 'a',
      sources: [web()] as never,
      state: 'done',
      fromNotes: true,
      model: 'm',
      mode: 'research',
      research: steps,
    });
    expect(log[0]?.[1]).toMatchObject({ mode: 'research', research: steps });
  });

  it('lists research chats like any other, by their first answer line', async () => {
    result = {
      data: [{ id: 'c1', title: 'R', updated_at: 'u', ai_turns: [{ answer: '## Short' }] }],
      error: null,
    };
    expect(await listChats()).toEqual([
      { id: 'c1', title: 'R', updatedAt: 'u', firstAnswerLine: 'Short', waiting: false },
    ]);
  });

  it('saves the chat web switch alone, on that chat only', async () => {
    result = { data: null, error: null };
    await setChatWeb('c1', false);
    expect(log).toEqual([
      ['ai_chats.update', { web: false }],
      ['ai_chats.eq', 'id', 'c1'],
    ]);
  });
});

describe('formats with web sources', () => {
  const turn = {
    question: 'Q?',
    answer: '## Short answer [1][2]\nBody [3].',
    sources: [
      { ...note, title: 'Home [net]' },
      web({ n: 2, title: 'Page [x]\nline', url: 'https://example.test/a(b)' }),
      web({ n: 3, title: '', host: 'other.test', url: 'https://other.test/' }),
    ] as never,
  };

  it('saves web sources as markdown links with the host', () => {
    const { body } = turnToMarkdown(turn, {
      title: true,
      answer: false,
      markers: true,
      sources: true,
    });
    expect(body).toBe(
      [
        '## Sources',
        '- [1] [[Home net]]',
        '- [2] [Page x line](https://example.test/a%28b%29) (example.test)',
        '- [3] [other.test](https://other.test/) (other.test)',
      ].join('\n'),
    );
  });

  it('copies web sources as title and host in plain text', () => {
    expect(turnToClipboard(turn)).toBe(
      [
        '## Short answer [1][2]\nBody [3].',
        '',
        'Sources',
        '[1] Home [net]',
        '[2] Page [x] line (example.test)',
        '[3] other.test (other.test)',
      ].join('\n'),
    );
  });

  it('starts a list line at the heading text, without the marker', () => {
    expect(firstAnswerLine('## Short answer [1]\nBody')).toBe('Short answer');
    expect(firstAnswerLine('\n\n### **Bold** heading\nx')).toBe('Bold heading');
  });
});
