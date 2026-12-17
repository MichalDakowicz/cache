import { describe, expect, it } from 'vitest';
import { cardParts, noteLabel, splitNote } from '../noteView/noteText';
import { docExcerpt, wordCount } from '../docs/text';
import { joinImages, moveToTextTop, restoreImage, splitImages } from './frame';
import { findImageTokens, removeImage, serializeImageToken } from './tokens';

const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
const H = serializeImageToken({ id: id(1), place: 'header', caption: 'road' });
const T = serializeImageToken({ id: id(2), place: 'text', caption: 'admin' });
const A = serializeImageToken({ id: id(3), place: 'attachment', caption: '' });

describe('splitImages / joinImages', () => {
  it.each([
    `${H}\nTitle\nbody\n${T}\n${A}`,
    `${H}\n\nuntitled\n${A}`,
    `${H}`,
    'plain\n\ntext\n',
    '',
  ])('round-trips %j', (body) => expect(joinImages(splitImages(body))).toBe(body));

  it('leaves in-text images in the text', () => {
    expect(splitImages(`${H}\na\n${T}\n${A}`)).toEqual({ head: [H], text: `a\n${T}`, attach: [A] });
  });
});

describe('moveToTextTop', () => {
  const inText = T.replace(id(2), id(1)).replace('admin', 'road');
  const move = (body: string, kind: 'note' | 'doc' = 'note') => moveToTextTop(body, id(1), kind);

  it('lands under a note title and the untitled blank line', () => {
    expect(move(`${H}\nTitle\nbody`)).toBe(`Title\n${inText}\nbody`);
    expect(move(`${H}\n\nbody`)).toBe(`\n${inText}\nbody`);
  });

  it('lands first in a list note, an empty note and a doc', () => {
    expect(move(`${H}\n- [ ] a`)).toBe(`${inText}\n- [ ] a`);
    expect(move(H)).toBe(inText);
    expect(move(`${H}\n# Title`, 'doc')).toBe(`${inText}\n# Title`);
  });
});

it('restores a removed image on its line', () => {
  const body = `Title\n${T}\nend`;
  const [token] = findImageTokens(body);
  expect(restoreImage(removeImage(body, id(2)), token!)).toBe(body);
});

describe('image lines in titles and cards', () => {
  it('are never a title', () => {
    expect(splitNote(`${T}\nnext`).title).toBe('');
    expect(noteLabel(`${H}\nCabin\nx`)).toBe('Cabin');
    expect(noteLabel(`\n${T}\nsome words`)).toBe('some words');
  });

  it('are counted, not shown, on a card', () => {
    const parts = cardParts({ body: `${H}\nCabin\nGo.\n${T}\n${A}`, checklist: [] });
    expect(parts).toMatchObject({ title: 'Cabin', text: 'Go.', attachCount: 1 });
    expect(parts.pics).toEqual([id(1)]);
    expect(parts.firstTextPic).toBe(id(2));
  });

  it('stay out of a doc excerpt and word count', () => {
    expect(docExcerpt(`${H}\n# Title\nBody.\n${T}`)).toBe('Body.');
    expect(wordCount(`${H}\none two`)).toBe(2);
  });
});
