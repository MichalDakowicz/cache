import { describe, expect, it } from 'vitest';
import type { EnvTree } from '@cache/core';
import { dropProjectId, fileNameFor, projectNameFor } from './envDrop';

const meta = { createdAt: '', updatedAt: '' };
const tree: EnvTree = ['p1', 'p2'].map((id) => ({
  project: { id, name: id, ...meta },
  files: [],
}));

describe('drop target project', () => {
  it('is the project of the group it landed on', () => {
    expect(dropProjectId(tree, 'p2', 'p1')).toBe('p2');
  });
  it('is the open file project when it landed on no group', () => {
    expect(dropProjectId(tree, undefined, 'p1')).toBe('p1');
  });
  it('ignores a group that is gone, and is null with nothing to go on', () => {
    expect(dropProjectId(tree, 'gone', 'p1')).toBe('p1');
    expect(dropProjectId(tree, undefined, undefined)).toBeNull();
    expect(dropProjectId([], 'p1', 'p1')).toBeNull();
  });
});

describe('names from files', () => {
  it('takes the base name of a dropped file', () => {
    expect(fileNameFor('dir/.env.local')).toBe('.env.local');
    expect(fileNameFor(String.raw`C:\work\.env`)).toBe('.env');
  });
  it('makes a project name from it', () => {
    expect(projectNameFor('matro.env')).toBe('matro');
    expect(projectNameFor('.env.production')).toBe('');
    expect(projectNameFor('dir/matro.env')).toBe('matro');
    expect(projectNameFor('.env')).toBe('');
  });
});
