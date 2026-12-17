import { describe, expect, it } from 'vitest';
import type { Folder } from '@cache/core';
import { resolveFolder } from './resolveFolder';

const f = (id: string, parentId: string | null = null, over: Partial<Folder> = {}): Folder => ({
  id,
  workspaceId: 'school',
  parentId,
  name: id,
  deletedAt: null,
  deletedContents: null,
  createdAt: 'c',
  updatedAt: 'u',
  ...over,
});
const folders = [
  f('Maths'),
  f('Algebra', 'Maths'),
  f('Homework', 'Algebra', { deletedAt: 'x', deletedContents: 'move' }),
];

describe('resolveFolder', () => {
  it('keeps the remembered folder while it is alive in the workspace', () => {
    expect(resolveFolder('Algebra', 'school', folders)).toBe('Algebra');
  });
  it('falls back to the nearest folder above one that was deleted', () => {
    expect(resolveFolder('Homework', 'school', folders)).toBe('Algebra');
    const both = [folders[0]!, f('Algebra', 'Maths', { deletedAt: 'x' }), folders[2]!];
    expect(resolveFolder('Homework', 'school', both)).toBe('Maths');
  });
  it('falls back to the workspace top when nothing above is left', () => {
    const none = folders.map((x) => ({ ...x, deletedAt: 'x' }));
    expect(resolveFolder('Homework', 'school', none)).toBeNull();
  });
  it('is the top for no folder, an unknown one, or one of another workspace', () => {
    expect(resolveFolder(null, 'school', folders)).toBeNull();
    expect(resolveFolder('nope', 'school', folders)).toBeNull();
    expect(resolveFolder('Maths', 'main', folders)).toBeNull();
    expect(resolveFolder('Maths', null, folders)).toBeNull();
  });
});
