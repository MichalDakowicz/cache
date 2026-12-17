import { describe, expect, it } from 'vitest';
import type { Folder } from '@cache/core';
import { crumbsOf } from './folderCrumbs';

const f = (id: string, parentId: string | null = null): Folder => ({
  id,
  workspaceId: 'school',
  parentId,
  name: id,
  deletedAt: null,
  deletedContents: null,
  createdAt: 'c',
  updatedAt: 'u',
});
const maths = f('Maths');
const algebra = f('Algebra', 'Maths');
const homework = f('Homework', 'Algebra');

describe('crumbsOf', () => {
  it('has none at the top of a workspace', () => {
    expect(crumbsOf('School', [])).toEqual([]);
  });
  it('is the workspace alone one level down', () => {
    expect(crumbsOf('School', [maths]).map((c) => [c.label, c.to])).toEqual([['School', null]]);
  });
  it('adds the folder above two levels down', () => {
    expect(crumbsOf('School', [maths, algebra]).map((c) => [c.label, c.to])).toEqual([
      ['School', null],
      ['Maths', 'Maths'],
    ]);
  });
  it('collapses a deeper path to the workspace and … for the level just above', () => {
    const crumbs = crumbsOf('School', [maths, algebra, homework]);
    expect(crumbs.map((c) => [c.label, c.to])).toEqual([
      ['School', null],
      ['…', 'Algebra'],
    ]);
    expect(crumbs[1]?.title).toBe('School › Maths › Algebra');
  });
});
