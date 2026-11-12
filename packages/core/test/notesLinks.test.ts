import { describe, expect, it } from 'vitest';
import {
  backlinksTo,
  extractWikilinks,
  findNoteByTitle,
  parseReminder,
  reminderFromBody,
  reminderLine,
  type Note,
} from '../src/notes';

// Monday 9 Nov 2026, 10:00 local
const now = new Date(2026, 10, 9, 10, 0, 0);
const at = (d: Date | null) =>
  d ? [d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()] : null;

describe('parseReminder', () => {
  it('reads days with times', () => {
    expect(at(parseReminder('tomorrow 9am', now))).toEqual([11, 10, 9, 0]);
    expect(at(parseReminder('tomorrow at 5:30 pm', now))).toEqual([11, 10, 17, 30]);
    expect(at(parseReminder('today 17:00', now))).toEqual([11, 9, 17, 0]);
    expect(at(parseReminder('tonight', now))).toEqual([11, 9, 20, 0]);
  });
  it('defaults a day to 09:00', () => {
    expect(at(parseReminder('tomorrow', now))).toEqual([11, 10, 9, 0]);
    expect(at(parseReminder('friday', now))).toEqual([11, 13, 9, 0]);
  });
  it('reads relative spans', () => {
    expect(at(parseReminder('in 2 hours', now))).toEqual([11, 9, 12, 0]);
    expect(at(parseReminder('in 45 min', now))).toEqual([11, 9, 10, 45]);
    expect(at(parseReminder('in a week', now))).toEqual([11, 16, 10, 0]);
    expect(at(parseReminder('in 3 days at 8am', now))).toEqual([11, 12, 8, 0]);
  });
  it('reads weekdays, always in the future', () => {
    expect(at(parseReminder('next monday', now))).toEqual([11, 16, 9, 0]);
    expect(at(parseReminder('monday 8:15', now))).toEqual([11, 16, 8, 15]);
    expect(at(parseReminder('next week', now))).toEqual([11, 16, 9, 0]);
  });
  it('rolls a bare time to its next occurrence', () => {
    expect(at(parseReminder('5pm', now))).toEqual([11, 9, 17, 0]);
    expect(at(parseReminder('8am', now))).toEqual([11, 10, 8, 0]);
  });
  it('gives null for nonsense or the past', () => {
    expect(parseReminder('whenever', now)).toBeNull();
    expect(parseReminder('today 8am', now)).toBeNull();
    expect(parseReminder('at 25:00', now)).toBeNull();
  });
});

describe('reminderFromBody', () => {
  it('uses a "remind me" line only', () => {
    const body = 'Call mum\nremind me tomorrow 9am';
    expect(reminderFromBody(body, now)).toBe(new Date(2026, 10, 10, 9).toISOString());
    expect(reminderLine(body)).toBe('remind me tomorrow 9am');
    expect(reminderFromBody('call mum tomorrow', now)).toBeNull();
    expect(reminderLine('call mum tomorrow')).toBeNull();
  });
});

const note = (id: string, title: string, body: string, updatedAt = '2026-11-01'): Note => ({
  id,
  title,
  body,
  checklist: [],
  tags: [],
  pinned: false,
  tint: null,
  aiExcluded: false,
  archivedAt: null,
  trashedAt: null,
  remindAt: null,
  updatedAt,
  createdAt: updatedAt,
});

describe('wikilinks', () => {
  it('extracts unique titles', () => {
    expect(extractWikilinks('see [[NAS]] and [[ nas ]] and [[Plan]]\n[[x\ny]]')).toEqual([
      'NAS',
      'Plan',
    ]);
  });
  it('finds notes by title and backlinks', () => {
    const nas = note('1', 'NAS', 'NAS\ndisk');
    const a = note('2', 'Index', 'Index\n[[nas]]', '2026-11-02');
    const b = note('3', 'Other', 'Other\n[[NAS]]', '2026-11-03');
    expect(findNoteByTitle([a, nas], 'nas')?.id).toBe('1');
    expect(backlinksTo([nas, a, b], nas).map((n) => n.id)).toEqual(['3', '2']);
    expect(backlinksTo([nas, a], note('9', '', ''))).toEqual([]);
  });
});
