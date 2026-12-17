import { describe, expect, it } from 'vitest';
import { askScopeText } from './searchScope';

describe('askScopeText', () => {
  it("is the board's line for a workspace, every workspace, and an unnamed one", () => {
    const tail = ' Answers point back to where they came from.';
    expect(askScopeText('this', 'Main')).toBe(`Ask across the notes and docs in Main.${tail}`);
    expect(askScopeText('all', 'Main')).toBe(
      `Ask across the notes and docs in every workspace.${tail}`,
    );
    expect(askScopeText('this', '')).toBe(
      `Ask across the notes and docs in this workspace.${tail}`,
    );
  });
  it('names the folder for This folder, and says "this folder" when it has no name', () => {
    const tail = ' Answers point back to where they came from.';
    expect(askScopeText('folder', 'School', 'Maths')).toBe(
      `Ask across the notes and docs in Maths.${tail}`,
    );
    expect(askScopeText('folder', 'School', '')).toBe(
      `Ask across the notes and docs in this folder.${tail}`,
    );
  });
});
