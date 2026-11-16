import { afterEach, describe, expect, it, vi } from 'vitest';
import { abortError, anySignal, isAbortError } from '../src/platform/abort';
import { deepClone } from '../src/platform/clone';
import { setKeyValueStore, type KeyValueStore } from '../src/platform';
import { keyValueStore } from '../src/platform/keyValue';
import { keepQuestion, listKept } from '../src/ai/local';
import { readPending, startOfflineChat } from '../src/ai/offlineChats';
import { readOwnOllama, writeOwnOllama } from '../src/ai/own/settings';

afterEach(() => {
  vi.unstubAllGlobals();
  setKeyValueStore(null);
});

describe('abortError', () => {
  it('is a DOMException where there is one', () => {
    const e = abortError();
    expect(e).toBeInstanceOf(DOMException);
    expect(isAbortError(e)).toBe(true);
  });

  it('is a plain Error named AbortError where there is none', () => {
    vi.stubGlobal('DOMException', undefined);
    const e = abortError();
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('AbortError');
    expect(isAbortError(e)).toBe(true);
    expect(isAbortError(new Error('x'))).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });
});

describe('anySignal without AbortSignal.any', () => {
  it('follows whichever signal aborts first, with its reason', () => {
    vi.stubGlobal(
      'AbortSignal',
      Object.assign(function () {}, { any: undefined }),
    );
    const a = new AbortController();
    const b = new AbortController();
    const any = anySignal([a.signal, b.signal]);
    expect(any.aborted).toBe(false);
    b.abort('stop');
    expect(any.aborted).toBe(true);
    expect(any.reason).toBe('stop');
  });

  it('is aborted at once when one already is', () => {
    vi.stubGlobal(
      'AbortSignal',
      Object.assign(function () {}, { any: undefined }),
    );
    const a = new AbortController();
    a.abort('done');
    const any = anySignal([new AbortController().signal, a.signal]);
    expect(any.aborted).toBe(true);
    expect(any.reason).toBe('done');
  });
});

describe('deepClone without structuredClone', () => {
  it('copies rows, typed arrays, dates, maps and sets without sharing anything', () => {
    vi.stubGlobal('structuredClone', undefined);
    const value = {
      id: 'a',
      nested: { list: [1, { x: null }], gone: undefined },
      vector: new Float32Array([0.5, 1.5]),
      bytes: new Uint8Array([1, 2]),
      at: new Date(5),
      map: new Map([['k', { v: 1 }]]),
      set: new Set([1]),
    };
    const copy = deepClone(value);
    expect(copy).toEqual(value);
    expect(copy.vector).toBeInstanceOf(Float32Array);
    expect(copy.nested).not.toBe(value.nested);
    expect(copy.vector).not.toBe(value.vector);
    copy.vector[0] = 9;
    expect(value.vector[0]).toBe(0.5);
  });
});

describe('the key-value store', () => {
  const memory = () => {
    const data = new Map<string, string>();
    const store: KeyValueStore = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    };
    return { data, store };
  };

  it('defaults to localStorage, looked up at every call', () => {
    const { store } = memory();
    vi.stubGlobal('localStorage', store);
    expect(keyValueStore()).toBe(store);
  });

  it('is used by the kept questions, offline chats and own Ollama settings', () => {
    const { data, store } = memory();
    vi.stubGlobal('localStorage', undefined);
    setKeyValueStore(store);
    keepQuestion({
      id: 'k',
      chatId: null,
      q: 'question',
      mode: 'ask',
      createdAt: '2026-11-12T10:00:00Z',
    });
    expect(listKept().map((k) => k.id)).toEqual(['k']);
    const chat = startOfflineChat({ title: 'Offline' });
    expect(readPending().map((c) => c.id)).toEqual([chat.id]);
    writeOwnOllama({ chatModel: 'm' });
    expect(readOwnOllama().chatModel).toBe('m');
    expect([...data.keys()].sort()).toEqual(['cache-ai-kept', 'cache-ai-offline', 'cache-ai-own']);
  });
});

describe('anySignal listener cleanup', () => {
  it('removes its listeners from the other signals once one aborted', () => {
    vi.stubGlobal(
      'AbortSignal',
      Object.assign(function () {}, { any: undefined }),
    );
    const a = new AbortController();
    const b = new AbortController();
    const add = vi.spyOn(b.signal, 'addEventListener');
    const remove = vi.spyOn(b.signal, 'removeEventListener');
    anySignal([a.signal, b.signal]);
    a.abort('x');
    expect(remove).toHaveBeenCalledWith('abort', add.mock.calls[0]?.[1]);
  });
});
