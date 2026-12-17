import { describe, expect, it } from 'vitest';
import { badgeLabel, editedShort, topLine } from './labels';

describe('doc labels', () => {
  const NOW = new Date('2026-11-09T12:00:00Z').getTime();
  const ago = (ms: number) => new Date(NOW - ms).toISOString();
  it('says when it was edited', () => {
    expect([ago(0), ago(3_600_000), ago(3 * 86_400_000)].map((t) => editedShort(t, NOW))).toEqual([
      'edited just now',
      'edited 1h ago',
      'edited 3d ago',
    ]);
  });
  it('writes the badge and the top line', () => {
    const body = `# T\n${'word '.repeat(1283)}`;
    expect(badgeLabel(body)).toBe('Doc · 1,284 words');
    expect(topLine(['homelab'], ago(0), body, NOW)).toBe(
      '#homelab · edited just now · 1,284 words · 6 min read',
    );
  });
});
