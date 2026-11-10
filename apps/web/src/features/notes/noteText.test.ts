import { describe, expect, it } from 'vitest';
import {
  ageLabel,
  cardParts,
  editedLabel,
  joinNote,
  linkHost,
  reminderLabel,
  splitForSheet,
  splitNote,
  toChecklist,
} from './noteText';

const NOW = new Date('2026-11-09T12:00:00').getTime();
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

describe('splitNote / joinNote', () => {
  it('uses the first line as the title when there is more below', () => {
    expect(splitNote('NAS\n192.168.1.40\nSMB')).toEqual({
      title: 'NAS',
      rest: '192.168.1.40\nSMB',
    });
  });

  it('leaves a single line, a list start or a code fence untitled', () => {
    expect(splitNote('just a thought')).toEqual({ title: '', rest: 'just a thought' });
    expect(splitNote('- [ ] milk\n- [ ] eggs').title).toBe('');
    expect(splitNote('```\nls\n```').title).toBe('');
  });

  it('round-trips', () => {
    for (const body of ['NAS\nip', 'one line', '- [ ] a\n- [x] b']) {
      const { title, rest } = splitNote(body);
      expect(joinNote(title, rest)).toBe(body);
    }
  });

  it('joins a title with an empty body without a trailing newline', () => {
    expect(joinNote('Title', '')).toBe('Title');
  });
});

describe('cardParts', () => {
  it('shows text under a title', () => {
    const c = cardParts({ body: 'Focus\nCache desktop UI.', checklist: [] });
    expect(c).toMatchObject({ title: 'Focus', text: 'Cache desktop UI.', code: null, link: null });
  });

  it('shows a note that is only a link as the link row alone', () => {
    const c = cardParts({ body: 'https://www.transitions.dev/x', checklist: [] });
    expect(c).toMatchObject({ text: '', link: 'transitions.dev' });
    expect(cardParts({ body: 'T\nsee https://a.dev/x', checklist: [] }).text).toBe(
      'see https://a.dev/x',
    );
  });

  it('drops checklist lines from the text', () => {
    const c = cardParts({ body: 'Groceries\n- [ ] milk\n- [x] rice', checklist: [] });
    expect(c.text).toBe('');
    expect(c.title).toBe('Groceries');
  });

  it('shows a fenced block as code and a url as a link row', () => {
    expect(cardParts({ body: 'Docker\n```\nprune\n```', checklist: [] }).code).toBe('prune');
    expect(cardParts({ body: 'Ref\nsee https://www.transitions.dev/x', checklist: [] }).link).toBe(
      'transitions.dev',
    );
  });
});

describe('linkHost', () => {
  it('returns the host without www', () => {
    expect(linkHost('https://www.example.com/a?b=1')).toBe('example.com');
    expect(linkHost('no link here')).toBeNull();
  });
});

describe('toChecklist', () => {
  it('starts a list from nothing', () => {
    expect(toChecklist('')).toBe('- [ ] ');
  });

  it('prefixes plain lines and keeps existing items and blanks', () => {
    expect(toChecklist('a\n\n- [x] b')).toBe('- [ ] a\n\n- [x] b');
  });
});

describe('labels', () => {
  it('ages like the cards', () => {
    expect(ageLabel(daysAgo(0), NOW)).toBe('Today');
    expect(ageLabel(daysAgo(2), NOW)).toBe('2d');
    expect(ageLabel(daysAgo(8), NOW)).toBe('1w');
    expect(ageLabel(daysAgo(45), NOW)).toBe('1mo');
    expect(ageLabel(daysAgo(400), NOW)).toBe('1y');
  });

  it('says how long ago a note was edited', () => {
    expect(editedLabel(daysAgo(2), NOW)).toBe('Edited 2 days ago');
    expect(editedLabel(new Date(NOW - 3_600_000).toISOString(), NOW)).toBe('Edited 1 hour ago');
    expect(editedLabel(new Date(NOW - 5 * 60_000).toISOString(), NOW)).toBe('Edited 5 min ago');
  });

  it('words reminders by day', () => {
    const now = new Date('2026-11-09T09:00:00');
    expect(reminderLabel('2026-11-10T17:00:00', now)).toBe('Reminder · tomorrow 17:00');
    expect(reminderLabel('2026-11-09T18:30:00', now)).toBe('Reminder · today 18:30');
  });
});

describe('splitForSheet', () => {
  it('shows a single plain line as the title', () => {
    expect(splitForSheet('QA link target')).toEqual({ title: 'QA link target', rest: '' });
    expect(joinNote('QA link target', '')).toBe('QA link target');
  });

  it('keeps list starts and code fences as body, and splits multi-line notes', () => {
    expect(splitForSheet('- [ ] milk')).toEqual({ title: '', rest: '- [ ] milk' });
    expect(splitForSheet('```ls')).toEqual({ title: '', rest: '```ls' });
    expect(splitForSheet('NAS\nip')).toEqual({ title: 'NAS', rest: 'ip' });
  });
});
