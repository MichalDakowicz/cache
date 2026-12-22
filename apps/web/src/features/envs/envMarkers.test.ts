import { describe, expect, it } from 'vitest';
import { parseDotenv } from '@cache/core';
import {
  diffMarkers,
  exampleFile,
  exampleMissing,
  ghostKeys,
  siblingBase,
  differLabel,
} from './envMarkers';

const p = parseDotenv;

describe('diff markers', () => {
  const base = p('PORT=8080\nAPI_KEY=fake-value-1\nONLY_BASE=fake-value-2\n');
  const file = p('PORT=9090\nAPI_KEY=fake-value-1\nONLY_FILE=fake-value-3\n');

  it('marks changed and file-only keys, and lists keys the base has that the file lacks', () => {
    const m = diffMarkers(file, base);
    expect(Object.fromEntries(m.marks)).toEqual({ ONLY_FILE: 'only', PORT: 'changed' });
    expect(m.missing).toEqual(['ONLY_BASE']);
    expect(m.count).toBe(3);
  });

  it('has nothing for identical files', () => {
    const m = diffMarkers(base, base);
    expect(m.count).toBe(0);
    expect(m.marks.size).toBe(0);
  });
});

describe('example check', () => {
  it('lists the keys the example has and the file lacks', () => {
    expect(exampleMissing(p('A=1\n'), p('A=\nB=\nC=\n'))).toEqual(['B', 'C']);
    expect(exampleMissing(p('A=1\nB=2\n'), p('A=\nB=\n'))).toEqual([]);
  });

  it('merges ghost keys once, in order', () => {
    expect(ghostKeys(['B', 'C'], ['C', 'D'])).toEqual(['B', 'C', 'D']);
    expect(ghostKeys([], [])).toEqual([]);
  });
});

describe('sibling files', () => {
  const files = [
    { id: '1', name: '.env' },
    { id: '2', name: '.env.production' },
    { id: '3', name: '.env.example' },
  ];

  it('finds .env only when another file is open', () => {
    expect(siblingBase(files, '2')?.id).toBe('1');
    expect(siblingBase(files, '1')).toBeNull();
  });

  it('finds .env.example only when another file is open', () => {
    expect(exampleFile(files, '1')?.id).toBe('3');
    expect(exampleFile(files, '3')).toBeNull();
    expect(exampleFile(files.slice(0, 2), '1')).toBeNull();
  });
});

describe('marker labels', () => {
  it('name what each dot and ghost line means', async () => {
    const { MARK_LABEL, MISSING_LABEL } = await import('./envMarkers');
    expect(MARK_LABEL.changed).toBe('Differs from .env');
    expect(MARK_LABEL.only).toBe('Not in .env');
    expect(MISSING_LABEL).toBe('Missing here');
  });
});

describe('differ count', () => {
  it('is worded for one and for several', () => {
    expect(differLabel(2)).toBe('2 differ from .env');
    expect(differLabel(1)).toBe('1 differs from .env');
  });
});
