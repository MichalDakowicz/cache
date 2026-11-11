import { describe, expect, it } from 'vitest';
import type { EnvEntry } from '@cache/core';
import { mergeText, planMerge } from './envMerge';

const meta = { createdAt: '', updatedAt: '' };
const kv = (id: string, key: string, value: string, pos: number): EnvEntry => ({
  type: 'entry',
  key,
  value,
  quote: '',
  exported: false,
  id,
  pos,
  ...meta,
});
const existing: EnvEntry[] = [
  { type: 'comment', text: '# server', id: 'c0', pos: 0, ...meta },
  kv('a', 'PORT', '8080', 1),
  kv('b', 'API_KEY', 'fake-value-1', 2),
];

describe('merge plan', () => {
  it('adds new keys, updates changed ones, and leaves the same ones alone', () => {
    const plan = planMerge(existing, 'PORT=8080\nAPI_KEY=fake-value-2\nNEW_ONE=fake-value-3\n');
    expect(plan.added).toBe(1);
    expect(plan.updated).toBe(1);
    expect(plan.adds).toEqual([
      { type: 'entry', key: 'NEW_ONE', value: 'fake-value-3', quote: '', exported: false },
    ]);
    expect(plan.updates[0]).toMatchObject({
      id: 'b',
      line: { key: 'API_KEY', value: 'fake-value-2' },
    });
    expect(plan.updates[0]?.before).toMatchObject({ key: 'API_KEY', value: 'fake-value-1' });
  });

  it('never removes: keys missing from the pasted text stay', () => {
    const plan = planMerge(existing, 'ONLY=fake-value-1');
    expect(plan.updates).toEqual([]);
    expect(plan.added).toBe(1);
  });

  it('keeps the comments directly above a new key, not those above known ones', () => {
    const text = [
      '# about port',
      'PORT=8080',
      '',
      '# new section',
      '# second line',
      'NEW_ONE=fake-value-3',
      '',
    ].join('\n');
    const plan = planMerge(existing, text);
    expect(plan.adds.map((l) => l.type)).toEqual(['comment', 'comment', 'entry']);
    expect(plan.adds[0]).toEqual({ type: 'comment', text: '# new section' });
  });

  it('drops blank lines and counts a repeated new key once, the last winning', () => {
    const plan = planMerge([], 'A=fake-value-1\n\nA=fake-value-2\n');
    expect(plan.added).toBe(1);
    expect(plan.adds).toEqual([
      { type: 'entry', key: 'A', value: 'fake-value-2', quote: '', exported: false },
    ]);
  });

  it('keeps the existing line own settings when only the value changes', () => {
    const withMask = { ...kv('m', 'PORT', '1', 0), masked: true, exported: true } as EnvEntry;
    const plan = planMerge([withMask], 'PORT=2');
    expect(plan.updates[0]?.line).toMatchObject({ value: '2', masked: true, exported: true });
  });

  it('plans nothing for the same content', () => {
    const plan = planMerge(existing, 'PORT=8080\nAPI_KEY=fake-value-1');
    expect(plan.added + plan.updated).toBe(0);
  });

  it('plans nothing for text without keys', () => {
    expect(planMerge(existing, 'just some words').adds).toEqual([]);
  });
});

describe('merge toast', () => {
  it('leaves out a zero part, and says nothing for no change', () => {
    expect(mergeText(3, 2)).toBe('Added 3 keys · updated 2');
    expect(mergeText(1, 0)).toBe('Added 1 key');
    expect(mergeText(0, 2)).toBe('Updated 2');
    expect(mergeText(0, 0)).toBeNull();
  });
});

describe('empty incoming values', () => {
  it('never blank a value that is set: a .env.example pasted on a real file changes nothing', () => {
    const plan = planMerge(existing, 'PORT=\nAPI_KEY=\n');
    expect(plan.updates).toEqual([]);
    expect(plan.added + plan.updated).toBe(0);
  });
  it('still add an empty key that is new, and fill an empty one that is set later', () => {
    const plan = planMerge([kv('e', 'EMPTY', '', 0)], 'EMPTY=fake-value-1\nNEW=\n');
    expect(plan.updated).toBe(1);
    expect(plan.added).toBe(1);
  });
  it('leave an earlier incoming value for that key standing', () => {
    const plan = planMerge(existing, 'PORT=9090\nPORT=\n');
    expect(plan.updates[0]?.line).toMatchObject({ value: '9090' });
  });
  it('word the stopped toast after what was done', async () => {
    const { mergeStoppedText } = await import('./envMerge');
    expect(mergeStoppedText(2, 1)).toBe('Added 2 keys · updated 1 · Could not reach the server');
    expect(mergeStoppedText(0, 0)).toBe('Could not reach the server');
  });
});
