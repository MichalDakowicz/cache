import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_OWN_URL,
  clearOwnOllama,
  readOwnOllama,
  rememberSearchModel,
  validOwnUrl,
  writeOwnOllama,
} from '../src/ai/own/settings';
import { clearAiLocal } from '../src/ai/local';

describe('validOwnUrl', () => {
  it.each([
    ['http://localhost:11434', 'http://localhost:11434'],
    ['http://localhost:11434/', 'http://localhost:11434'],
    ['https://127.0.0.1:8443', 'https://127.0.0.1:8443'],
    ['http://[::1]:11434', 'http://[::1]:11434'],
    ['  localhost:11434  ', 'http://localhost:11434'],
    ['HTTP://LOCALHOST', 'http://localhost'],
  ])('accepts %s', (input, want) => expect(validOwnUrl(input)).toBe(want));

  it.each([
    '',
    'http://192.168.1.5:11434',
    'http://example.com',
    'http://localhost.example.com',
    'http://127.0.0.2:11434',
    'ftp://localhost',
    'http://user:pw@localhost:11434',
    'http://localhost:11434/api',
    'http://localhost:11434/?x=1',
    'http://0.0.0.0:11434',
    'not a url at all',
  ])('refuses %j', (input) => expect(validOwnUrl(input)).toBeNull());
});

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

describe('the setting on this device', () => {
  it('is off by default, with the usual local address', () => {
    expect(readOwnOllama()).toEqual({
      on: false,
      url: DEFAULT_OWN_URL,
      chatModel: null,
      searchModel: null,
    });
  });

  it('keeps what was written, refuses an address that is not this computer, and is cleared on leaving', () => {
    writeOwnOllama({ on: true, chatModel: 'llama3.2:3b' });
    writeOwnOllama({ url: 'http://10.0.0.5:11434' });
    expect(readOwnOllama()).toMatchObject({
      on: true,
      chatModel: 'llama3.2:3b',
      url: DEFAULT_OWN_URL,
    });
    writeOwnOllama({ url: 'http://127.0.0.1:9999' });
    expect(readOwnOllama().url).toBe('http://127.0.0.1:9999');
    clearAiLocal();
    expect(readOwnOllama().on).toBe(false);
    expect(Object.keys(data)).toEqual([]);
  });

  it('ignores a stored address that is not this computer', () => {
    data['cache-ai-own'] = JSON.stringify({ on: true, url: 'http://evil.test' });
    expect(readOwnOllama().url).toBe(DEFAULT_OWN_URL);
    clearOwnOllama();
  });

  it('remembers the server search model', () => {
    rememberSearchModel('embeddinggemma');
    expect(readOwnOllama().searchModel).toBe('embeddinggemma');
  });
});
