import { describe, expect, it } from 'vitest';
import { createStaged, finishesOnFlush } from './captureStage';

const A = '0f8e1c2a-0000-4000-8000-00000000000a';
const B = '0f8e1c2a-0000-4000-8000-00000000000b';
const line = (id: string) => `![](cache-image:${id})`;

describe('staged capture pictures', () => {
  it('claims the pictures the text holds, in text order, and drops the rest', () => {
    const staged = createStaged<string>();
    staged.add(A, 'fileA');
    staged.add(B, 'fileB');
    const claimed = staged.claim(`x\n${line(B)}`);
    expect(claimed.ids).toEqual([B]);
    expect(claimed.files).toEqual(['fileB']);
    expect([...claimed.dropped.keys()]).toEqual([A]);
    expect(staged.has(A) || staged.has(B)).toBe(false);
  });

  it('puts claimed pictures back when the note could not be saved', () => {
    const staged = createStaged<string>();
    staged.add(A, 'fileA');
    const claimed = staged.claim(line(A));
    staged.restore(claimed.ids, claimed.files);
    expect(staged.has(A)).toBe(true);
    expect(staged.claim(line(A)).files).toEqual(['fileA']);
  });

  it('an image-only text claims its picture', () => {
    const staged = createStaged<string>();
    staged.add(A, 'fileA');
    expect(staged.claim(line(A)).ids).toEqual([A]);
  });

  it('ignores a line of a picture that was never staged', () => {
    expect(createStaged<string>().claim(line(A)).ids).toEqual([]);
  });
});

describe('capture on flush', () => {
  it('saves what is written when the app goes to the background', () => {
    expect(finishesOnFlush(false, false)).toBe(true);
  });
  it('waits while the gallery or camera is open', () => {
    expect(finishesOnFlush(false, true)).toBe(false);
  });
  it('saves nothing empty', () => {
    expect(finishesOnFlush(true, false)).toBe(false);
  });
});
