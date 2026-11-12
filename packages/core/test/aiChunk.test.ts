import { describe, expect, it } from 'vitest';
import {
  MAX_CHARS,
  MAX_PIECES,
  OVERLAP_CHARS,
  chunkText,
  documentText,
  queryText,
  sections,
} from '../../../supabase/functions/ai/chunk';

const para = (n: number, size = 600) => `Paragraph ${n} `.padEnd(size, 'fake words here ').trim();

describe('chunkText', () => {
  it('gives nothing for an empty note and the title alone for a title-only one', () => {
    expect(chunkText('', '')).toEqual([]);
    expect(chunkText('  ', ' \n\n ')).toEqual([]);
    expect(chunkText('Fake title', '')).toEqual([{ heading: '', content: 'Fake title' }]);
  });

  it('keeps a short note as one piece, whatever it contains', () => {
    const body = '# Fake heading\r\n\r\nSome fake text.\r\n\r\n## Another\r\n\r\nMore.';
    const pieces = chunkText('T', body);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]?.heading).toBe('');
    expect(pieces[0]?.content).toContain('Some fake text.');
    expect(pieces[0]?.content).not.toContain('\r');
  });

  it('splits long text at headings and records the heading path', () => {
    const body = [
      'Intro line before any heading.',
      '# Backups',
      para(1, 900),
      '## Restore',
      para(2, 900),
      '## Schedule',
      para(3, 900),
      '# Other',
      para(4, 900),
    ].join('\n\n');
    const pieces = chunkText('Fake doc', body);
    expect(pieces.map((p) => p.heading)).toEqual([
      '',
      'Backups',
      'Backups › Restore',
      'Backups › Schedule',
      'Other',
    ]);
    expect(pieces[0]?.content).toBe('Intro line before any heading.');
    expect(pieces[2]?.content).toContain('Paragraph 2');
    expect(pieces.every((p) => p.content.length <= MAX_CHARS)).toBe(true);
  });

  it('does not treat # lines inside code fences as headings', () => {
    const body = ['# Real', '```', '# not a heading', '```', para(1, 2100)].join('\n');
    expect(sections(body).map((s) => s.heading)).toEqual(['Real']);
  });

  it('packs paragraphs up to the size and overlaps the next piece with the tail of the last', () => {
    const body = Array.from({ length: 12 }, (_, i) => para(i)).join('\n\n');
    const pieces = chunkText('T', body);
    expect(pieces.length).toBeGreaterThan(2);
    for (const p of pieces) expect(p.content.length).toBeLessThanOrEqual(MAX_CHARS);
    for (let i = 1; i < pieces.length; i++) {
      const prev = pieces[i - 1]!.content;
      const head = pieces[i]!.content.slice(0, 40);
      expect(prev.slice(-(OVERLAP_CHARS + 10))).toContain(head);
    }
    const all = pieces.map((p) => p.content).join('\n');
    for (let i = 0; i < 12; i++) expect(all).toContain(`Paragraph ${i} `);
  });

  it('cuts one very long paragraph into overlapping pieces without losing words', () => {
    const body = Array.from({ length: 1500 }, (_, i) => `w${i}`).join(' ');
    const pieces = chunkText('T', body);
    expect(pieces.length).toBeGreaterThanOrEqual(3);
    for (const p of pieces) expect(p.content.length).toBeLessThanOrEqual(MAX_CHARS);
    const seen = new Set(pieces.flatMap((p) => p.content.split(/\s+/)));
    for (let i = 0; i < 1500; i++) expect(seen.has(`w${i}`)).toBe(true);
    const first = pieces[0]!.content;
    const second = pieces[1]!.content;
    expect(first.slice(-(OVERLAP_CHARS + 10))).toContain(second.split(' ')[0]!);
  });

  it('cuts a paragraph with no spaces at the size limit', () => {
    const pieces = chunkText('T', 'x'.repeat(5000));
    expect(pieces.length).toBeGreaterThanOrEqual(3);
    for (const p of pieces) expect(p.content.length).toBeLessThanOrEqual(MAX_CHARS);
  });

  it('caps the pieces per row', () => {
    const body = Array.from({ length: 400 }, (_, i) => `# H${i}\n\n${para(i, 2100)}`).join('\n\n');
    expect(chunkText('T', body).length).toBe(MAX_PIECES);
  });
});

describe('prompt formats', () => {
  it('embeds documents as title and heading path plus text', () => {
    expect(documentText('Fake title', { heading: 'Backups › Restore', content: 'Body.' })).toBe(
      'title: Fake title | text: Backups › Restore\nBody.',
    );
    expect(documentText('  ', { heading: '', content: 'Body.' })).toBe('title: none | text: Body.');
  });

  it('shortens a very long title', () => {
    const t = documentText('t'.repeat(500), { heading: '', content: 'x' });
    expect(t.length).toBeLessThan(260);
  });

  it('embeds queries with the search task prefix', () => {
    expect(queryText('fake backup steps')).toBe('task: search result | query: fake backup steps');
  });
});
