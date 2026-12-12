import { describe, expect, it } from 'vitest';
import {
  deleteNeedsAsk,
  deleteSub,
  deleteTitle,
  deletedText,
  EMPTY_DELETED,
  movedText,
} from '../src/workspaces';

describe('the delete choice', () => {
  it('goes at once when the workspace is empty and asks when it holds anything', () => {
    expect(deleteNeedsAsk(0)).toBe(false);
    expect(deleteNeedsAsk(1)).toBe(true);
    expect(deleteNeedsAsk(12)).toBe(true);
  });
  it('names the workspace in the title, and says "this workspace" when it has no name', () => {
    expect(deleteTitle('Matro release')).toBe('Delete “Matro release”?');
    expect(deleteTitle('')).toBe('Delete this workspace?');
  });
  it('says how many notes and docs are in it', () => {
    expect(deleteSub(12)).toBe('12 notes and docs are in it. What should happen to them?');
    expect(deleteSub(2)).toBe('2 notes and docs are in it. What should happen to them?');
  });
  it('uses the singular for exactly one item', () => {
    expect(deleteSub(1)).toBe('1 note or doc is in it. What should happen to them?');
  });
});

describe('the toasts after a delete', () => {
  it('says where moved items went, with how many', () => {
    expect(deletedText('move', 12, 'Main')).toBe('Workspace deleted · 12 moved to Main');
  });
  it('says the trash keeps them 30 days when they went with it', () => {
    expect(deletedText('trash', 12, 'Main')).toBe('Workspace deleted · 30 days to undo');
  });
  it('is the bare line for the empty delete', () => {
    expect(EMPTY_DELETED).toBe('Workspace deleted');
  });
});

describe('movedText', () => {
  it('names the target, or just says Moved for a blank name', () => {
    expect(movedText('Home lab')).toBe('Moved to Home lab');
    expect(movedText('')).toBe('Moved');
  });
});
