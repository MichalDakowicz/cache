import { describe, expect, it } from 'vitest';
import { historyRows, lineLabel } from './historyRows';
import { replacedLabel } from './vaultText';

const now = Date.parse('2026-11-10T12:00:00Z');
const at = (days: number) => new Date(now - days * 86_400_000).toISOString();

describe('historyRows', () => {
  it('keeps the newest-first order and says when each was replaced', () => {
    const rows = historyRows(
      [
        { id: 'b', password: 'fake-two', replacedAt: at(2) },
        { id: 'a', password: 'fake-one', replacedAt: at(95) },
      ],
      now,
    );
    expect(rows.map((r) => [r.id, r.when])).toEqual([
      ['b', 'Replaced 2 days ago'],
      ['a', 'Replaced 3 months ago'],
    ]);
  });
  it('is empty for no history', () => {
    expect(historyRows([], now)).toEqual([]);
  });
});

describe('replacedLabel', () => {
  it('shares the header wording for the rest', () => {
    expect(replacedLabel(at(0), now)).toBe('Replaced just now');
    expect(replacedLabel(new Date(now - 3_600_000).toISOString(), now)).toBe('Replaced 1 hour ago');
  });
});

describe('lineLabel', () => {
  it('names the button by the replaced text', () => {
    const when = replacedLabel(at(90), now);
    expect(lineLabel('Show', when)).toBe('Show password replaced 3 months ago');
    expect(lineLabel('Hide', when)).toBe('Hide password replaced 3 months ago');
    expect(lineLabel('Copy', when)).toBe('Copy password replaced 3 months ago');
  });
});
