import { describe, expect, it } from 'vitest';
import {
  chunkText,
  documentText,
  queryText,
  stripLone,
} from '../../../supabase/functions/ai/chunk';

const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const EMOJI = '\u{1F600}';

describe('surrogate safety', () => {
  it('strips unpaired surrogates and keeps real pairs', () => {
    expect(stripLone('a\uD83Db')).toBe('ab');
    expect(stripLone('a\uDE00b')).toBe('ab');
    expect(stripLone(`a${EMOJI}b`)).toBe(`a${EMOJI}b`);
  });

  it('never splits an emoji when it cuts a long paragraph with no spaces', () => {
    const pieces = chunkText('T', EMOJI.repeat(3000));
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) expect(p.content).not.toMatch(LONE);
    expect(pieces.map((p) => p.content).join('')).toContain(EMOJI.repeat(100));
  });

  it('never starts an overlap in the middle of an emoji', () => {
    const body = Array.from({ length: 12 }, (_, i) => `${i} ${EMOJI.repeat(300)}`).join('\n\n');
    const pieces = chunkText('T', body);
    expect(pieces.length).toBeGreaterThan(2);
    for (const p of pieces) expect(p.content).not.toMatch(LONE);
  });

  it('cleans titles, headings, bodies and queries', () => {
    expect(chunkText('T\uD83D', '')[0]!.content).toBe('T');
    expect(chunkText('T', 'x\uDE00y')[0]!.content).toBe('xy');
    expect(documentText('A\uD83D', { heading: '', content: 'b' })).toBe('title: A | text: b');
    expect(queryText('q\uDE00')).toBe('task: search result | query: q');
    const long = `# ${EMOJI.repeat(100)}\n\n${'fake words here '.repeat(200)}`;
    for (const p of chunkText('T', long)) {
      expect(p.heading).not.toMatch(LONE);
      expect(p.content).not.toMatch(LONE);
    }
  });
});
