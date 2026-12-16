import { describe, expect, it } from 'vitest';
import { parseRows, serializeRows } from '../noteView/bodyBlocks';
import { findLinks } from '../noteView/webLinks';
import { extractWikilinks } from '../notes/links';
import { deriveNoteTitle, deriveTitle, extractTags } from '../notes/text';
import {
  findImageTokens,
  parseImageLine,
  removeImage,
  serializeImageToken,
  setImageCaption,
  setImagePlace,
  stripImageTokens,
} from './tokens';

const A = '0b7f6c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b';
const B = '1c8a7d2f-3b4e-4f60-9bac-1d2e3f4a5b6c';
const C = '2d9b8e30-4c5f-4071-acbd-2e3f4a5b6c7d';
const tok = (id: string, caption = '', place: 'text' | 'header' | 'attachment' = 'text') =>
  serializeImageToken({ id, caption, place });

describe('image tokens', () => {
  it('serializes the three places', () => {
    expect(tok(A, 'Cat')).toBe(`![Cat](cache-image:${A})`);
    expect(tok(A, '', 'header')).toBe(`![](cache-image:${A} "header")`);
    expect(tok(A, 'x', 'attachment')).toBe(`![x](cache-image:${A} "attachment")`);
  });

  it('escapes and round-trips a caption', () => {
    const caption = 'a ] b \\ c [d](e)';
    const line = tok(A, caption, 'header');
    expect(line).toBe(`![a \\] b \\\\ c [d\\](e)](cache-image:${A} "header")`);
    expect(parseImageLine(line)).toEqual({ id: A, place: 'header', caption });
  });

  it('folds line breaks in a caption', () => {
    expect(parseImageLine(tok(A, 'one\ntwo'))?.caption).toBe('one two');
  });

  it('rejects anything that is not a whole token line', () => {
    expect(parseImageLine(`see ![x](cache-image:${A})`)).toBeNull();
    expect(parseImageLine(`![x](cache-image:${A} "footer")`)).toBeNull();
    expect(parseImageLine('![x](cache-image:not-a-uuid)')).toBeNull();
    expect(parseImageLine('![x](https://example.com/a.png)')).toBeNull();
    expect(parseImageLine(`![a]b](cache-image:${A})`)).toBeNull();
  });

  it('reads an uppercase id as lowercase and tolerates edge spaces', () => {
    expect(parseImageLine(`  ![](cache-image:${A.toUpperCase()})  `)?.id).toBe(A);
  });

  it('finds every token with its line', () => {
    const body = `${tok(A, '', 'header')}\nTitle\n${tok(B, 'mid')}\ntext\n${tok(C, '', 'attachment')}`;
    expect(findImageTokens(body)).toEqual([
      { id: A, place: 'header', caption: '', line: 0 },
      { id: B, place: 'text', caption: 'mid', line: 2 },
      { id: C, place: 'attachment', caption: '', line: 4 },
    ]);
  });

  it('sets a caption and removes a token', () => {
    const body = `one\n${tok(A, 'old')}\ntwo`;
    expect(setImageCaption(body, A, 'new]')).toBe(`one\n${tok(A, 'new]')}\ntwo`);
    expect(removeImage(body, A)).toBe('one\ntwo');
    expect(removeImage(body, B)).toBe(body);
  });

  it('gathers headers at the top and attachments at the end', () => {
    const body = `${tok(A, '', 'header')}\nTitle\n${tok(B)}\ntext\n${tok(C, '', 'attachment')}`;
    expect(setImagePlace(body, B, 'header')).toBe(
      `${tok(A, '', 'header')}\n${tok(B, '', 'header')}\nTitle\ntext\n${tok(C, '', 'attachment')}`,
    );
    expect(setImagePlace(body, B, 'attachment')).toBe(
      `${tok(A, '', 'header')}\nTitle\ntext\n${tok(C, '', 'attachment')}\n${tok(B, '', 'attachment')}`,
    );
    // back into the text: it stays on its line, right after the headers
    expect(setImagePlace(body, A, 'text')).toBe(
      `${tok(A)}\nTitle\n${tok(B)}\ntext\n${tok(C, '', 'attachment')}`,
    );
    expect(setImagePlace(body, '00000000-0000-4000-8000-000000000000', 'header')).toBe(body);
  });

  it('strips tokens to their captions', () => {
    const body = `${tok(A, '', 'header')}\nTitle\n${tok(B, 'a [b] \\ c')}\nend`;
    expect(stripImageTokens(body)).toBe('Title\na [b] \\ c\nend');
    expect(stripImageTokens('plain')).toBe('plain');
  });
});

describe('token lines elsewhere', () => {
  const head = tok(A, 'Holiday #beach [[Trip]] https://x.dev', 'header');

  it('are never a title', () => {
    expect(deriveNoteTitle(`${head}\nReal title\nbody`)).toBe('Real title');
    expect(deriveNoteTitle(`${head}\n\nplain`)).toBe('');
    expect(deriveNoteTitle(head)).toBe('');
    expect(deriveTitle(`${head}\n# Doc title`)).toBe('Doc title');
  });

  it('never carry tags, wikilinks or web links', () => {
    expect(extractTags(`${head}\n#real`)).toEqual(['real']);
    expect(extractWikilinks(`${head}\n[[Other]]`)).toEqual(['Other']);
    const text = `${head}\nsee https://a.dev`;
    expect(findLinks(text)).toEqual([
      { start: text.indexOf('https://a.dev'), end: text.length, url: 'https://a.dev/' },
    ]);
  });

  it('stay one plain row in a note', () => {
    let n = 0;
    const body = `${head}\n- [ ] milk\n${tok(B)}`;
    const rows = parseRows(body, () => n++);
    expect(rows[0]).toMatchObject({ check: false, bullet: false, ordered: null, text: head });
    expect(rows[2]?.text).toBe(tok(B));
    expect(serializeRows(rows)).toBe(body);
  });
});
