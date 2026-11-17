import { describe, expect, it } from 'vitest';
import { opensOnClick, opensOnKey } from './openLink';

describe('opensOnClick', () => {
  it('opens on a plain click outside the editor', () => {
    expect(opensOnClick(false, { ctrlKey: false, metaKey: false })).toBe(true);
  });
  it('needs Ctrl or Cmd inside the editor', () => {
    expect(opensOnClick(true, { ctrlKey: false, metaKey: false })).toBe(false);
    expect(opensOnClick(true, { ctrlKey: true, metaKey: false })).toBe(true);
    expect(opensOnClick(true, { ctrlKey: false, metaKey: true })).toBe(true);
  });
});

describe('opensOnKey', () => {
  it('is Enter with Ctrl or Cmd', () => {
    expect(opensOnKey({ key: 'Enter', ctrlKey: true, metaKey: false })).toBe(true);
    expect(opensOnKey({ key: 'Enter', ctrlKey: false, metaKey: true })).toBe(true);
    expect(opensOnKey({ key: 'Enter', ctrlKey: false, metaKey: false })).toBe(false);
    expect(opensOnKey({ key: 'a', ctrlKey: true, metaKey: false })).toBe(false);
  });
});
