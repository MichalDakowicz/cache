import { describe, expect, it } from 'vitest';
import { clampRow, openRowVerdict, type OpenRowFacts } from './openRowVerdict';

const facts = (over: Partial<OpenRowFacts> = {}): OpenRowFacts => ({
  snapshot: { updatedAt: '2026-11-11T10:00:02Z', body: 'theirs', editedBy: 'other' },
  pending: false,
  idle: true,
  text: 'mine',
  held: { updatedAt: '2026-11-11T10:00:00Z', body: 'mine' },
  deviceId: 'me',
  ...over,
});

describe('openRowVerdict', () => {
  it("swaps another device's text in when nothing is typed here", () => {
    expect(openRowVerdict(facts())).toBe('adopt');
  });

  it("adopts the merged result of this device's own save when idle", () => {
    const own = { updatedAt: '2026-11-11T10:00:05Z', body: 'merged', editedBy: 'me' };
    expect(openRowVerdict(facts({ snapshot: own }))).toBe('adopt');
  });

  it('hints instead of touching the editor while typing or while edits are queued', () => {
    expect(openRowVerdict(facts({ idle: false }))).toBe('hint');
    expect(openRowVerdict(facts({ pending: true }))).toBe('hint');
  });

  it("does not hint about this device's own earlier save landing", () => {
    const own = { updatedAt: '2026-11-11T10:00:05Z', body: 'earlier', editedBy: 'me' };
    expect(openRowVerdict(facts({ snapshot: own, idle: false }))).toBe('none');
  });

  it('treats an edit with no known device as another device', () => {
    const snapshot = { updatedAt: '2026-11-11T10:00:05Z', body: 'sql', editedBy: null };
    expect(openRowVerdict(facts({ snapshot, idle: false }))).toBe('hint');
  });

  it('does nothing when the text is the same, the version is not newer, or there is none', () => {
    expect(openRowVerdict(facts({ text: 'theirs' }))).toBe('none');
    const old = { updatedAt: '2026-11-11T10:00:00Z', body: 'older', editedBy: 'other' };
    expect(openRowVerdict(facts({ snapshot: old }))).toBe('none');
    expect(openRowVerdict(facts({ snapshot: null }))).toBe('none');
  });

  it('adopts for an editor that holds no version yet', () => {
    expect(openRowVerdict(facts({ held: null }))).toBe('adopt');
  });
});

describe('clampRow', () => {
  it('keeps the line index inside the new text', () => {
    expect(clampRow(3, 10)).toBe(3);
    expect(clampRow(9, 4)).toBe(3);
    expect(clampRow(2, 0)).toBe(0);
  });
});
