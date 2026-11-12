import { describe, expect, it } from 'vitest';
import {
  EMBED_DIMS,
  canonicalModel,
  classifyModel,
  normalizeBase,
  parseEmbeddings,
  parseRequest,
  parseTags,
  shapeIndex,
  shapeSettings,
  usableForSearch,
  vectorLiteral,
} from '../../../supabase/functions/ai/lib';

const ID = '3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b';

describe('parseRequest', () => {
  it('accepts every op with its defaults', () => {
    expect(parseRequest({ op: 'status' })).toEqual({ op: 'status' });
    expect(parseRequest({ op: 'embed', kind: 'note', id: ID.toUpperCase() })).toEqual({
      op: 'embed',
      kind: 'note',
      id: ID,
    });
    expect(parseRequest({ op: 'catchup' })).toEqual({ op: 'catchup', limit: 8 });
    expect(parseRequest({ op: 'catchup', limit: 16 })).toEqual({ op: 'catchup', limit: 16 });
    expect(parseRequest({ op: 'search', q: 'fake', tsq: 'fake:*' })).toEqual({
      op: 'search',
      q: 'fake',
      tsq: 'fake:*',
      lim: 20,
    });
    expect(parseRequest({ op: 'search', q: 'fake' })).toMatchObject({ tsq: '' });
    expect(parseRequest({ op: 'settings', contextK: 8 })).toEqual({
      op: 'settings',
      chatModel: null,
      contextK: 8,
      searchModel: null,
    });
  });

  it('rejects junk, unknown ops and bad fields', () => {
    const bad: unknown[] = [
      null,
      'status',
      [],
      {},
      { op: 'nope' },
      { op: 'embed', kind: 'vault', id: ID },
      { op: 'embed', kind: 'doc', id: 'not-a-uuid' },
      { op: 'embed', kind: 'doc', id: `${ID}; drop table notes` },
      { op: 'embed', kind: 'doc' },
      { op: 'catchup', limit: 0 },
      { op: 'catchup', limit: 17 },
      { op: 'catchup', limit: 1.5 },
      { op: 'catchup', limit: '8' },
      { op: 'search' },
      { op: 'search', q: 5 },
      { op: 'search', q: 'x', tsq: 'y'.repeat(1001) },
      { op: 'search', q: 'x', lim: 51 },
      { op: 'search', q: 'x', lim: 0 },
      { op: 'settings', contextK: 7 },
      { op: 'settings', contextK: '8' },
      { op: 'settings', chatModel: '' },
      { op: 'settings', chatModel: '../etc' },
      { op: 'settings', searchModel: 'a b' },
      { op: 'settings', searchModel: 3 },
    ];
    for (const b of bad) expect(parseRequest(b), JSON.stringify(b)).toBeNull();
  });

  it('accepts real model names with tags and namespaces', () => {
    for (const name of [
      'gemma4:e4b',
      'embeddinggemma',
      'library/qwen3:8b',
      'hf.co/x/y-GGUF:Q4_K_M',
    ]) {
      expect(parseRequest({ op: 'settings', chatModel: name })).not.toBeNull();
    }
  });
});

describe('model names without :latest', () => {
  it('drops only a trailing :latest', () => {
    expect(canonicalModel('embeddinggemma:latest')).toBe('embeddinggemma');
    expect(canonicalModel('embeddinggemma')).toBe('embeddinggemma');
    expect(canonicalModel('gemma4:e4b')).toBe('gemma4:e4b');
    expect(canonicalModel('hf.co/x/y:latest')).toBe('hf.co/x/y');
  });

  it('applies to installed lists, requested settings and the stored row', () => {
    expect(parseTags({ models: [{ name: 'fake-embed:latest', size: 1 }] })).toEqual([
      { name: 'fake-embed', sizeBytes: 1 },
    ]);
    expect(parseRequest({ op: 'settings', searchModel: 'fake-embed:latest' })).toMatchObject({
      searchModel: 'fake-embed',
    });
    expect(
      shapeSettings({
        chat_model: 'fake-chat:latest',
        context_k: 8,
        search_model: 'fake-embed:latest',
      }),
    ).toEqual({ chatModel: 'fake-chat', contextK: 8, searchModel: 'fake-embed' });
  });
});

describe('shapeSettings', () => {
  it('maps the row and refuses anything off-schema', () => {
    expect(
      shapeSettings({ chat_model: 'fake-chat', context_k: 32, search_model: 'fake-embed' }),
    ).toEqual({ chatModel: 'fake-chat', contextK: 32, searchModel: 'fake-embed' });
    expect(shapeSettings({ chat_model: 'a', context_k: 9, search_model: 'b' })).toBeNull();
    expect(shapeSettings(null)).toBeNull();
  });
});

describe('model lists from Ollama payloads', () => {
  const tags = {
    models: [
      { name: 'fake-chat:1b', size: 1000 },
      { name: 'fake-embed', size: 200 },
      { name: 'fake-vision:2b', size: 'big' },
      { name: 'bad name', size: 1 },
      { size: 3 },
    ],
  };

  it('reads names and sizes and skips malformed entries', () => {
    expect(parseTags(tags)).toEqual([
      { name: 'fake-chat:1b', sizeBytes: 1000 },
      { name: 'fake-embed', sizeBytes: 200 },
      { name: 'fake-vision:2b', sizeBytes: 0 },
    ]);
    expect(parseTags(null)).toEqual([]);
    expect(parseTags({ models: 'x' })).toEqual([]);
  });

  it('classifies by capability and reads numbers under the architecture prefix', () => {
    expect(
      classifyModel('fake-chat:1b', 1000, {
        capabilities: ['completion', 'tools'],
        model_info: { 'general.architecture': 'fakearch', 'fakearch.context_length': 131072 },
      }),
    ).toEqual({
      type: 'chat',
      model: { name: 'fake-chat:1b', sizeBytes: 1000, contextLength: 131072 },
    });
    expect(
      classifyModel('fake-embed', 200, {
        capabilities: ['embedding'],
        model_info: {
          'general.architecture': 'fakearch',
          'fakearch.embedding_length': 768,
          'fakearch.context_length': 2048,
        },
      }),
    ).toEqual({ type: 'embed', model: { name: 'fake-embed', sizeBytes: 200, dims: 768 } });
  });

  it('falls back to any *.context_length key and to 0 when there is none', () => {
    const chat = classifyModel('m', 1, {
      capabilities: ['completion'],
      model_info: { 'other.context_length': 4096 },
    });
    expect(chat).toMatchObject({ model: { contextLength: 4096 } });
    expect(classifyModel('m', 1, { capabilities: ['completion'] })).toMatchObject({
      model: { contextLength: 0 },
    });
  });

  it('leaves out models that are neither, or whose answer is unusable', () => {
    expect(classifyModel('m', 1, { capabilities: ['vision'] })).toBeNull();
    expect(classifyModel('m', 1, { error: 'nope' })).toBeNull();
    expect(classifyModel('m', 1, null)).toBeNull();
  });

  it('only offers embedding models of the column width for search', () => {
    expect(usableForSearch({ name: 'a', sizeBytes: 1, dims: EMBED_DIMS })).toBe(true);
    expect(usableForSearch({ name: 'a', sizeBytes: 1, dims: 1024 })).toBe(false);
    expect(usableForSearch({ name: 'a', sizeBytes: 1, dims: 0 })).toBe(false);
  });
});

describe('shapeIndex', () => {
  it('derives waiting from the counts row', () => {
    expect(shapeIndex([{ total: 10, indexed: 7 }])).toEqual({ total: 10, indexed: 7, waiting: 3 });
    expect(shapeIndex([{ total: 0, indexed: 0 }])).toEqual({ total: 0, indexed: 0, waiting: 0 });
  });
  it('never reports more indexed than total, and survives odd answers', () => {
    expect(shapeIndex([{ total: 2, indexed: 5 }])).toEqual({ total: 2, indexed: 2, waiting: 0 });
    expect(shapeIndex([])).toEqual({ total: 0, indexed: 0, waiting: 0 });
    expect(shapeIndex(null)).toEqual({ total: 0, indexed: 0, waiting: 0 });
  });
});

describe('embeddings', () => {
  const vec = (n = EMBED_DIMS) => Array.from({ length: n }, (_, i) => i / 1000);

  it('accepts one vector of the right width per input', () => {
    expect(parseEmbeddings({ embeddings: [vec(), vec()] }, 2)).toHaveLength(2);
  });

  it('rejects a wrong count, width or non-numbers', () => {
    expect(parseEmbeddings({ embeddings: [vec()] }, 2)).toBeNull();
    expect(parseEmbeddings({ embeddings: [vec(10)] }, 1)).toBeNull();
    expect(parseEmbeddings({ embeddings: [[...vec(767), 'x']] }, 1)).toBeNull();
    expect(parseEmbeddings({ embeddings: [[...vec(767), NaN]] }, 1)).toBeNull();
    expect(parseEmbeddings({}, 1)).toBeNull();
    expect(parseEmbeddings(null, 1)).toBeNull();
  });

  it('writes pgvector text form', () => {
    expect(vectorLiteral([0.5, -1, 2])).toBe('[0.5,-1,2]');
  });
});

describe('normalizeBase', () => {
  it('drops trailing slashes and whitespace', () => {
    expect(normalizeBase(' http://ollama-proxy.test:11435/ ')).toBe(
      'http://ollama-proxy.test:11435',
    );
    expect(normalizeBase('')).toBe('');
  });
});
