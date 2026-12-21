import { describe, expect, it } from 'vitest';
import { bodyBlocks, insertImageRows, joinNote, splitNote } from '@cache/core';
import { roundTrip } from '../../lib/rowsEdit';
import {
  addTextLines,
  canonicalBody,
  composeBody,
  composeText,
  takeBody,
  textLine,
} from './noteFrame';

const A = '0f8e1c2a-0000-4000-8000-00000000000a';
const B = '0f8e1c2a-0000-4000-8000-00000000000b';
const C = '0f8e1c2a-0000-4000-8000-00000000000c';
const head = `![](cache-image:${A} "header")`;
const attach = `![](cache-image:${C} "attachment")`;
const inText = `![cap](cache-image:${B})`;

describe('a note body with images', () => {
  it('reads the title under a header image, not the image line', () => {
    const body = `${head}\nWeekend\nText\n${inText}\n${attach}`;
    const t = takeBody(body);
    expect(t.title).toBe('Weekend');
    expect(t.head).toEqual([head]);
    expect(t.attach).toEqual([attach]);
    expect(t.rest).toBe(`Text\n${inText}`);
    // without the split the header line would be the title
    expect(splitNote(body).title).toBe('');
  });

  it('saves the title back under the header and keeps every image', () => {
    const body = `${head}\nWeekend\nText\n${inText}\n${attach}`;
    const t = takeBody(body);
    expect(composeBody(t, t.title, t.rest)).toBe(body);
  });

  it('keeps a changed title when the body is saved', () => {
    const t = takeBody(`${head}\nWeekend\nText`);
    expect(composeBody(t, 'Trip', t.rest)).toBe(`${head}\nTrip\nText`);
  });

  it('an image first in the text is untitled, with no blank line above it', () => {
    expect(composeText('', inText)).toBe(inText);
    expect(composeText('', `${inText}\nafter`)).toBe(`${inText}\nafter`);
    expect(takeBody(inText).title).toBe('');
    expect(composeText('Name', inText)).toBe(joinNote('Name', inText));
  });

  it('a note of header images only has no title and no text', () => {
    const t = takeBody(head);
    expect([t.title, t.rest]).toEqual(['', '']);
    expect(composeBody(t, '', '')).toBe(head);
  });

  it('is the same body once the rows have read and written it', () => {
    const body = `${head}\nTitle\n- a\n\n${inText}\n${attach}`;
    expect(canonicalBody(body, roundTrip)).toBe(`${head}\nTitle\n- a\n\n${inText}\n${attach}`);
  });

  it('adds a late picture at the end of the text, above the attachments', () => {
    const body = `Title\nText\n${attach}`;
    expect(addTextLines(body, [textLine(B)])).toBe(`Title\nText\n${textLine(B)}\n${attach}`);
    expect(addTextLines('', [textLine(B)])).toBe(textLine(B));
  });

  it('a pasted picture lands at the caret and the note reads back the same', () => {
    let n = 0;
    const rows = bodyBlocks.parseRows('hello world', () => ++n);
    const edit = insertImageRows(rows, [textLine(B)], { id: rows[0]!.id, offset: 5 }, () => ++n);
    const text = bodyBlocks.serializeRows(edit.rows);
    expect(text).toBe(`hello\n${textLine(B)}\n world`);
    const body = composeBody({ head: [], attach: [] }, 'Title', text);
    expect(takeBody(body).rest).toBe(text);
  });

  it('a picture with a caret row goes right after it, splitting no other line', () => {
    const body = composeBody({ head: [], attach: [] }, 'Title', 'Alpha\nNew\nBravo\nCharlie');
    const next = addTextLines(body, [textLine(B)], { row: 1, offset: 3 });
    expect(takeBody(next).rest).toBe(`Alpha\nNew\n${textLine(B)}\nBravo\nCharlie`);
    expect(takeBody(next).title).toBe('Title');
  });

  it('a picture with a caret row keeps the header and the attachment lines', () => {
    const next = addTextLines(`${head}\nTitle\nAlpha\nBravo\n${attach}`, [textLine(B)], {
      row: 0,
      offset: 5,
    });
    expect(next).toBe(`${head}\nTitle\nAlpha\n${textLine(B)}\nBravo\n${attach}`);
  });
});
