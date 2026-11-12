import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SAVE_CHOICE,
  clearAiLocal,
  dropKept,
  keepQuestion,
  listKept,
  loadSaveChoice,
  storeSaveChoice,
} from '../src/ai/local';
import type { KeptQuestion } from '../src/ai/types';

let data: Record<string, string>;

beforeEach(() => {
  data = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  });
});
afterEach(() => vi.unstubAllGlobals());

const kept = (id: string): KeptQuestion => ({
  id,
  chatId: null,
  q: `question ${id}`,
  mode: 'ask',
  createdAt: '2026-11-12T10:00:00Z',
});

describe('kept questions', () => {
  it('keeps, lists in order and drops', () => {
    keepQuestion(kept('a'));
    keepQuestion({ ...kept('b'), about: { text: 'x' } });
    expect(listKept().map((k) => k.id)).toEqual(['a', 'b']);
    keepQuestion({ ...kept('a'), q: 'again' });
    expect(listKept().map((k) => k.q)).toEqual(['question b', 'again']);
    dropKept('b');
    expect(listKept().map((k) => k.id)).toEqual(['a']);
  });
  it('keeps a research question and its web choice through storage', () => {
    keepQuestion({ ...kept('r'), mode: 'research', web: true });
    keepQuestion({ ...kept('f'), mode: 'find' });
    expect(listKept()).toEqual([
      { ...kept('r'), mode: 'research', web: true },
      { ...kept('f'), mode: 'find' },
    ]);
    // a later rewrite of the list must not lose it
    keepQuestion(kept('a'));
    dropKept('f');
    expect(listKept().map((k) => [k.id, k.mode])).toEqual([
      ['r', 'research'],
      ['a', 'ask'],
    ]);
    data['cache-ai-kept'] = JSON.stringify([{ ...kept('x'), mode: 'research', web: 'yes' }]);
    expect(listKept()).toEqual([]);
  });
  it('survives junk in storage', () => {
    data['cache-ai-kept'] = 'not json';
    expect(listKept()).toEqual([]);
    data['cache-ai-kept'] = JSON.stringify([kept('a'), { id: 1 }, null]);
    expect(listKept().map((k) => k.id)).toEqual(['a']);
  });
  it('does not throw when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    expect(() => keepQuestion(kept('a'))).not.toThrow();
    expect(listKept()).toEqual([]);
    expect(loadSaveChoice()).toEqual(DEFAULT_SAVE_CHOICE);
    expect(() => clearAiLocal()).not.toThrow();
  });
});

describe('save choice', () => {
  it('defaults to everything on, as a note', () => {
    expect(loadSaveChoice()).toEqual({
      title: true,
      answer: true,
      markers: true,
      sources: true,
      as: 'note',
    });
  });
  it('remembers the last choice and repairs bad fields', () => {
    storeSaveChoice({ title: false, answer: true, markers: false, sources: true, as: 'doc' });
    expect(loadSaveChoice()).toEqual({
      title: false,
      answer: true,
      markers: false,
      sources: true,
      as: 'doc',
    });
    data['cache-ai-save'] = JSON.stringify({ title: 'no', as: 'vault' });
    expect(loadSaveChoice()).toEqual(DEFAULT_SAVE_CHOICE);
  });
});

describe('clearAiLocal', () => {
  it('removes both keys and nothing else', () => {
    keepQuestion(kept('a'));
    storeSaveChoice(DEFAULT_SAVE_CHOICE);
    data.other = '1';
    clearAiLocal();
    expect(data).toEqual({ other: '1' });
  });
});
