import { describe, expect, it } from 'vitest';
import { splitNote } from '../noteView/noteText';
import { restoreImage, splitImages } from './frame';
import { keepNoteTitle } from './noteTitle';
import { findImageTokens, removeImage, serializeImageToken, setImagePlace } from './tokens';

const ID = '00000001-0000-4000-8000-000000000000';
const T = serializeImageToken({ id: ID, place: 'text', caption: '' });
const title = (body: string) => splitNote(splitImages(body).text).title;
const edit = (body: string, change: (b: string) => string) => keepNoteTitle(body, change(body));

describe('keepNoteTitle', () => {
  it('removing the first image of an untitled note keeps it untitled', () => {
    const body = `${T}\nshopping list`;
    expect(title(removeImage(body, ID))).toBe('shopping list');
    const next = edit(body, (b) => removeImage(b, ID));
    expect(title(next)).toBe('');
    expect(next).toBe('\nshopping list');
  });

  it('moving that image to the header keeps it untitled', () => {
    const next = edit(`${T}\nshopping list`, (b) => setImagePlace(b, ID, 'header'));
    expect(title(next)).toBe('');
    expect(next).toContain('shopping list');
  });

  it('Undo at old line zero does not demote a title added since', () => {
    const token = findImageTokens(`${T}\nprose`)[0]!;
    const now = 'Groceries\nprose';
    expect(title(restoreImage(now, token))).toBe('');
    const next = edit(now, (b) => restoreImage(b, token));
    expect(title(next)).toBe('Groceries');
    expect(next).toBe(`Groceries\n${T}\nprose`);
  });

  it('leaves edits that keep the title alone', () => {
    const body = `Title\n${T}\nprose`;
    expect(edit(body, (b) => removeImage(b, ID))).toBe(removeImage(body, ID));
  });
});
