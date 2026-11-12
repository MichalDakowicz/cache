import { describe, expect, it } from 'vitest';
import type { ChatModelInfo } from '@cache/core';
import { clampContext, contextOptions, formatSize, modelRows, selectModel } from './modelLimits';

const model = (over: Partial<ChatModelInfo> = {}): ChatModelInfo => ({
  name: 'm',
  sizeBytes: 9e9,
  contextLength: 32768,
  thinking: false,
  tools: false,
  ...over,
});

describe('model limits', () => {
  it('offers 4k to 32k, and 128k only for a model that holds it', () => {
    expect(contextOptions(model())).toEqual([4, 8, 16, 32]);
    expect(contextOptions(model({ contextLength: 131072 }))).toEqual([4, 8, 16, 32, 128]);
    expect(contextOptions(model({ contextLength: 8192 }))).toEqual([4, 8]);
    expect(contextOptions(undefined)).toEqual([4, 8, 16, 32]);
  });

  it('clamps to the largest allowed size', () => {
    expect(clampContext(128, model())).toBe(32);
    expect(clampContext(16, model({ contextLength: 8192 }))).toBe(8);
    expect(clampContext(8, model())).toBe(8);
  });

  it('keeps reasoning only for a model that can think', () => {
    const value = {
      model: 'a',
      contextK: 128 as const,
      think: 'high' as const,
      web: true,
      tools: [] as string[],
    };
    const models = [
      model({ name: 'a', contextLength: 131072, thinking: true }),
      model({ name: 'b' }),
    ];
    expect(selectModel(value, 'a', models)).toEqual(value);
    expect(selectModel(value, 'b', models)).toEqual({
      model: 'b',
      contextK: 32,
      think: 'off',
      web: true,
      tools: [],
    });
  });

  it('writes sizes and rows as drawn', () => {
    expect(formatSize(9e9)).toBe('9.0 GB');
    expect(formatSize(400e6)).toBe('400 MB');
    expect(modelRows([model({ name: 'x', thinking: true })], 'x')).toEqual([
      { name: 'x', thinking: true, detail: '9.0 GB · up to 32k' },
    ]);
    expect(modelRows([model({ contextLength: null })], 'm')[0]?.detail).toBe('9.0 GB');
    expect(modelRows([], 'only')).toEqual([{ name: 'only', thinking: false, detail: '' }]);
  });
});
