import { describe, expect, it } from 'vitest';
import type { Workspace } from '@cache/core';
import { placeLabel, withPlace } from './placeNames';

const ws = (id: string, name: string, extra: Partial<Workspace> = {}): Workspace => ({
  id,
  name,
  isMain: id === 'main',
  position: 0,
  deletedAt: null,
  deletedContents: null,
  createdAt: '',
  updatedAt: '',
  ...extra,
});
const main = ws('main', 'Main');
const lab = ws('lab', 'Home lab');
const blank = ws('blank', '');

describe('placeLabel', () => {
  it('names the workspace of an item while there is more than one', () => {
    expect(placeLabel({ workspaceId: 'lab' }, [main, lab], [main, lab])).toBe('Home lab');
    expect(placeLabel({ workspaceId: null }, [main, lab], [main, lab])).toBe('Main');
  });
  it('says nothing while only Main exists', () => {
    expect(placeLabel({ workspaceId: 'main' }, [main], [main])).toBe('');
  });
  it('says nothing for an unnamed workspace', () => {
    expect(placeLabel({ workspaceId: 'blank' }, [main, blank], [main, blank])).toBe('');
  });
  it('still names a workspace deleted together with its notes', () => {
    const gone = ws('lab', 'Home lab', { deletedAt: 't', deletedContents: 'trash' });
    expect(placeLabel({ workspaceId: 'lab' }, [main, gone], [main, blank])).toBe('Home lab');
  });
});

describe('withPlace', () => {
  it('appends the place after the hint, or leaves it alone', () => {
    expect(withPlace('#homelab', 'Main')).toBe('#homelab · Main');
    expect(withPlace('1mo', '')).toBe('1mo');
  });
});
