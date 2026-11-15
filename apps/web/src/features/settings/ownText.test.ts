import { describe, expect, it } from 'vitest';
import type { OwnView } from '../ai/ownStatus';
import { chatModelChoice, ownSearchHint, ownSub } from './ownText';

const view = (over: Partial<OwnView>): OwnView => ({
  state: 'ready',
  checked: true,
  url: 'http://localhost:11434',
  chatModel: 'llama3.2:3b',
  chatModels: [],
  searchModel: 'embeddinggemma',
  readyCount: 412,
  progress: null,
  ...over,
});

describe('ownSub', () => {
  it('adds who uses it only while the setting is off', () => {
    expect(ownSub(true)).toBe('Answers and meaning search while your server is away.');
    expect(ownSub(false)).toBe(
      'Answers and meaning search while your server is away. Only this computer uses it.',
    );
  });
});

describe('ownSearchHint', () => {
  it('says how many notes are ready offline', () => {
    expect(ownSearchHint(view({}))).toBe('embeddinggemma · 412 notes ready offline');
    expect(ownSearchHint(view({ readyCount: 1 }))).toBe('embeddinggemma · 1 note ready offline');
    expect(ownSearchHint(view({ readyCount: 1234 }))).toBe(
      'embeddinggemma · 1,234 notes ready offline',
    );
  });

  it("says the model isn't there when it is missing", () => {
    expect(ownSearchHint(view({ state: 'nomodel' }))).toBe(
      "embeddinggemma isn't on this computer. Meaning search needs it.",
    );
  });

  it('shows the pull and the getting ready progress', () => {
    expect(ownSearchHint(view({ state: 'pulling', progress: { kind: 'pull', pct: 42 } }))).toBe(
      'Pulling embeddinggemma · 42%',
    );
    expect(
      ownSearchHint(view({ state: 'syncing', progress: { kind: 'sync', done: 120, total: 412 } })),
    ).toBe('Getting notes ready offline · 120 of 412');
  });

  it('has no line while Ollama is away, off, or the model is not known yet', () => {
    expect(ownSearchHint(view({ state: 'unreachable' }))).toBeNull();
    expect(ownSearchHint(view({ state: 'off' }))).toBeNull();
    expect(ownSearchHint(view({ searchModel: null }))).toBeNull();
  });
});

describe('chatModelChoice', () => {
  it('lists the models last seen when Ollama is not reachable', () => {
    const m = { size: 1, contextMax: undefined, thinks: false, tools: false };
    const v = view({
      state: 'unreachable',
      chatModel: 'qwen3:8b',
      chatModels: [
        { name: 'qwen3:8b', ...m },
        { name: 'llama3.2:3b', ...m },
      ],
    });
    expect(chatModelChoice(v, 'qwen3:8b')).toEqual({
      value: 'qwen3:8b',
      names: ['qwen3:8b', 'llama3.2:3b'],
    });
  });

  it('is never an empty box: the saved model is the one option', () => {
    const v = view({ state: 'unreachable', chatModel: null, chatModels: [] });
    expect(chatModelChoice(v, 'qwen3:8b')).toEqual({ value: 'qwen3:8b', names: ['qwen3:8b'] });
  });
});
