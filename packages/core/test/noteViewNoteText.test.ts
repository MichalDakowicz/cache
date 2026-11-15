import { deriveNoteTitle, deriveTitle } from '../src';
import { describe, expect, it } from 'vitest';
import {
  ageLabel,
  cardParts,
  editedLabel,
  joinNote,
  linkHost,
  reminderLabel,
  firstWords,
  noteLabel,
  splitNote,
  toChecklist,
} from '../src/noteView/noteText';

const NOW = new Date('2026-11-09T12:00:00').getTime();
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

describe('splitNote / joinNote', () => {
  it('uses the first line as the title when there is more below', () => {
    expect(splitNote('NAS\n192.168.1.40\nSMB')).toEqual({
      title: 'NAS',
      rest: '192.168.1.40\nSMB',
    });
  });

  it('leaves a list start or a code fence untitled', () => {
    expect(splitNote('- [ ] milk\n- [ ] eggs').title).toBe('');
    expect(splitNote('```\nls\n```').title).toBe('');
  });

  it('round-trips', () => {
    for (const body of ['NAS\nip', 'one line', '\nbody only']) {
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
    expect(c).toMatchObject({ text: '', link: 'https://www.transitions.dev/x' });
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
      'https://www.transitions.dev/x',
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

describe('titled and untitled storage', () => {
  it('title only stays "Title" and reopens as the title', () => {
    expect(joinNote('Title', '')).toBe('Title');
    expect(splitNote('Title')).toEqual({ title: 'Title', rest: '' });
  });

  it('body only is kept with a leading newline, one line or several', () => {
    expect(joinNote('', 'one line')).toBe('\none line');
    expect(joinNote('', 'first\nsecond')).toBe('\nfirst\nsecond');
    expect(splitNote('\none line')).toEqual({ title: '', rest: 'one line' });
    expect(splitNote('\nfirst\nsecond')).toEqual({ title: '', rest: 'first\nsecond' });
    expect(joinNote('', '')).toBe('');
    expect(joinNote('', '\nalready')).toBe('\nalready');
  });

  it('title and body join with one newline', () => {
    expect(joinNote('NAS', 'ip')).toBe('NAS\nip');
    expect(splitNote('NAS\nip')).toEqual({ title: 'NAS', rest: 'ip' });
  });

  it('a legacy one-line note opens with its line as the title', () => {
    expect(splitNote('just a thought')).toEqual({ title: 'just a thought', rest: '' });
  });

  it('a legacy multi-line note keeps its first line as the title', () => {
    expect(splitNote('NAS\n192.168.1.40\nSMB')).toEqual({
      title: 'NAS',
      rest: '192.168.1.40\nSMB',
    });
  });

  it('cards: a one-line titled note shows as plain text, as before', () => {
    expect(cardParts({ body: 'just a thought', checklist: [] })).toMatchObject({
      title: null,
      text: 'just a thought',
    });
  });

  it('cards: an untitled note shows its body only', () => {
    expect(cardParts({ body: '\nfirst\nsecond', checklist: [] })).toMatchObject({
      title: null,
      text: 'first\nsecond',
    });
    expect(cardParts({ body: '\none line', checklist: [] })).toMatchObject({
      title: null,
      text: 'one line',
    });
  });

  it('names a note without a title by its first words', () => {
    expect(firstWords('- [ ] buy milk and eggs for the weekend soon')).toBe(
      'buy milk and eggs for the…',
    );
    expect(firstWords('\n\nsee [[Home lab]] later')).toBe('see Home lab later');
    expect(firstWords('')).toBe('');
    expect(noteLabel('NAS\nip')).toBe('NAS');
    expect(noteLabel('\nfirst thing\nsecond')).toBe('first thing');
  });

  it('finds the first web link anywhere in the note', () => {
    expect(cardParts({ body: 'see www.a.dev/x', checklist: [] }).link).toBe('https://www.a.dev/x');
    expect(cardParts({ body: 'T\nhttps://a.dev/', checklist: [] }).link).toBe('https://a.dev/');
  });
});

describe('opening a note and saving it unchanged', () => {
  const bodies: Record<string, string> = {
    'list first': '- [ ] milk\n- [ ] eggs',
    'fence first': '```\nls\n```\nnotes',
    'plain one line': 'one line',
    'title and body': 'NAS\nip\nSMB',
    'body only, one line': '\nbody',
    'body only, several lines': '\nfirst\nsecond\nthird',
    'title only': 'Title',
    'legacy blank first, then list': '\n- [ ] milk',
    empty: '',
  };
  for (const [name, body] of Object.entries(bodies)) {
    it(`keeps the stored body: ${name}`, () => {
      const { title, rest } = splitNote(body);
      expect(joinNote(title, rest)).toBe(body === '\n- [ ] milk' ? '- [ ] milk' : body);
    });
  }

  it('adds the blank line only for plain text left without a title', () => {
    expect(joinNote('', 'plain')).toBe('\nplain');
    expect(joinNote('', '- [ ] a')).toBe('- [ ] a');
    expect(joinNote('', '```\nx\n```')).toBe('```\nx\n```');
    expect(joinNote('', '  \n')).toBe('');
  });

  it('a list-first body keeps its old stored title, so wikilinks to it still work', () => {
    expect(deriveNoteTitle('- [ ] milk\n- [ ] eggs')).toBe('milk');
    expect(deriveNoteTitle('```\nls\n```\nnotes')).toBe('ls');
  });
});

describe('displayed title (splitNote) against stored title (deriveNoteTitle)', () => {
  const table: [string, string, string][] = [
    // body, displayed title, stored title
    ['NAS\nip', 'NAS', 'NAS'],
    ['one line', 'one line', 'one line'],
    ['# Heading\nx', '# Heading', 'Heading'],
    ['\nbody', '', ''],
    ['\n\nbody', '', ''],
    ['\n  \nbody', '', ''],
    ['- [ ] milk', '', 'milk'],
    ['```\nls\n```', '', 'ls'],
    ['\n- [ ] milk', '', 'milk'],
    ['', '', ''],
  ];
  for (const [body, shown, stored] of table) {
    it(JSON.stringify(body), () => {
      expect(splitNote(body).title).toBe(shown);
      expect(deriveNoteTitle(body)).toBe(stored);
      // a heading shown always has a stored title; a stored title without a heading is a list or fence
      if (shown) expect(stored).toBe(deriveTitle(body));
    });
  }
});

describe('cardParts link rules', () => {
  it('asks for the title of a link in plain text only', () => {
    expect(cardParts({ body: 'T\nsee https://a.dev/x', checklist: [] })).toMatchObject({
      link: 'https://a.dev/x',
      askTitle: true,
    });
    expect(cardParts({ body: 'T\n```\ncurl https://a.dev/x\n```', checklist: [] })).toMatchObject({
      link: 'https://a.dev/x',
      askTitle: false,
    });
    expect(cardParts({ body: 'T\nrun `curl https://a.dev/x`', checklist: [] }).askTitle).toBe(
      false,
    );
  });
  it('never asks about a private link', () => {
    expect(cardParts({ body: 'T\nhttps://a.dev/reset?token=1', checklist: [] }).askTitle).toBe(
      false,
    );
  });
});
