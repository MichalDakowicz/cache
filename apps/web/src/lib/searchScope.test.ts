import { describe, expect, it } from 'vitest';
import { askScopeText, effectiveScope, parseScope, workspaceParam } from './searchScope';

describe('parseScope', () => {
  it('reads "all" and treats anything else as this workspace', () => {
    expect(parseScope('all')).toBe('all');
    expect(parseScope('this')).toBe('this');
    expect(parseScope('every')).toBe('this');
    expect(parseScope(null)).toBe('this');
  });
});

describe('effectiveScope', () => {
  it('keeps the remembered choice while there is more than one workspace', () => {
    expect(effectiveScope('all', 2)).toBe('all');
    expect(effectiveScope('this', 3)).toBe('this');
  });
  it('is always this workspace while only Main exists, whatever was remembered', () => {
    expect(effectiveScope('all', 1)).toBe('this');
    expect(effectiveScope('all', 0)).toBe('this');
  });
});

describe('workspaceParam', () => {
  it('names the workspace in view, and nothing for all of them', () => {
    expect(workspaceParam('this', 'matro')).toBe('matro');
    expect(workspaceParam('all', 'matro')).toBeNull();
  });
  it('is null while Main is not known, so nothing is hidden', () => {
    expect(workspaceParam('this', null)).toBeNull();
  });
});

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
});
