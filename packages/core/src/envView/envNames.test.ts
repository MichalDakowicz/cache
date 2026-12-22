import { describe, expect, it } from 'vitest';
import { fileNamed, projectNamed, twinEntry } from './envNames';
import type { EnvTree } from './envTree';

const meta = { createdAt: '', updatedAt: '' };
const line = (id: string, key: string) =>
  ({ id, key, value: '', type: 'entry', quote: '', exported: false, pos: 0, ...meta }) as const;
const tree: EnvTree = [
  {
    project: { id: 'p', name: 'matro', ...meta },
    files: [{ file: { id: 'f', name: '.env', ...meta }, entries: [line('a', 'PORT')] }],
  },
];

describe('name clashes', () => {
  it('finds the other one, never the one being renamed', () => {
    expect(projectNamed(tree, 'matro')?.project.id).toBe('p');
    expect(projectNamed(tree, 'matro', 'p')).toBeUndefined();
    expect(fileNamed(tree[0]!, '.env')?.file.id).toBe('f');
    expect(fileNamed(tree[0]!, '.env', 'f')).toBeUndefined();
    expect(twinEntry(tree[0]!.files[0]!.entries, 'PORT')?.id).toBe('a');
    expect(twinEntry(tree[0]!.files[0]!.entries, 'PORT', 'a')).toBeUndefined();
  });
});
