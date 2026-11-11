import { describe, expect, it } from 'vitest';
import { pastedImage } from './pastedImage';

const png = { type: 'image/png' };

describe('a pasted image', () => {
  it('is taken when the clipboard holds only the image', () => {
    expect(pastedImage(['Files'], '', [png])).toBe(png);
  });
  it('is left alone when an Office app adds text and rtf', () => {
    expect(pastedImage(['text/plain', 'text/rtf', 'Files'], 'a\tb', [png])).toBeNull();
    expect(
      pastedImage(['text/plain', 'text/rtf', 'Files'], 'https://x.test/a.png', [png]),
    ).toBeNull();
  });
  it('is taken when Firefox adds the image address as text', () => {
    expect(pastedImage(['text/plain', 'Files'], ' https://example.test/qr.png ', [png])).toBe(png);
    expect(pastedImage(['text/plain', 'Files'], 'data:image/png;base64,AAAA', [png])).toBe(png);
  });
  it('is left alone when other text comes with it', () => {
    expect(pastedImage(['text/plain', 'Files'], 'hello world', [png])).toBeNull();
    expect(pastedImage(['text/plain', 'Files'], 'https://x.test/a b', [png])).toBeNull();
  });
  it('is null without an image file', () => {
    expect(pastedImage(['Files'], '', [{ type: 'application/pdf' }])).toBeNull();
    expect(pastedImage([], '', [])).toBeNull();
  });
});
