import { beforeEach, describe, expect, it, vi } from 'vitest';

const manipulate = vi.fn();
const deleted: string[] = [];
const files = new Map<string, Uint8Array>();

vi.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: (...a: unknown[]) => manipulate(...a) },
  SaveFormat: { WEBP: 'webp' },
}));
vi.mock('../../native/cacheDir', () => ({ deleteCacheFile: (u: string) => deleted.push(u) }));
vi.mock('../../native/readFile', () => ({
  readBytes: async (u: string) => files.get(u) ?? new Uint8Array(),
  readHead: (u: string, n: number) => (files.get(u) ?? new Uint8Array()).subarray(0, n),
}));

import { compress, LOAD_OPTIONS, SAVE_OPTIONS } from './compress';

const text = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const vp8xSave = () => vi.fn().mockResolvedValue({ uri: 'file:///out', width: 1, height: 1 });

const src = (mimeType: string, extra = {}) => ({
  uri: 'file:///a',
  mimeType,
  size: 10,
  name: 'a',
  ...extra,
});

const render = (save = vi.fn()) => {
  manipulate.mockReturnValue({
    renderAsync: async () => ({ width: 4000, height: 3000, saveAsync: save }),
  });
  return save;
};

describe('compress', () => {
  beforeEach(() => {
    manipulate.mockReset();
    deleted.length = 0;
    files.clear();
  });

  it('decodes within 2560 and saves WebP at 0.85, which drops EXIF and fixes orientation', async () => {
    expect(LOAD_OPTIONS).toEqual({ maxWidth: 2560, maxHeight: 2560 });
    expect(SAVE_OPTIONS).toEqual({ format: 'webp', compress: 0.85 });
    const save = render(
      vi.fn().mockResolvedValue({ uri: 'file:///out', width: 2560, height: 1920 }),
    );
    files.set('file:///a', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    files.set('file:///out', new Uint8Array([7, 7]));
    const made = await compress(src('image/jpeg'));
    expect(manipulate).toHaveBeenCalledWith('file:///a', LOAD_OPTIONS);
    expect(save).toHaveBeenCalledWith(SAVE_OPTIONS);
    expect(made).toEqual({
      bytes: new Uint8Array([7, 7]),
      mime: 'image/webp',
      width: 2560,
      height: 1920,
      originalMime: 'image/jpeg',
    });
    expect(deleted).toEqual(['file:///out']);
  });

  it('keeps the frames of an animated GIF but not its comments, with the size from the file', async () => {
    const head = [...text('GIF89a'), 1, 0, 1, 0, 0, 0, 0];
    const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
    const comment = [0x21, 0xfe, 1, 65, 0];
    files.set('file:///a', Uint8Array.from([...head, ...comment, ...frame, ...frame, 0x3b]));
    const save = render();
    const made = await compress(src('image/png', { width: 99, height: 99 }));
    expect(made).toEqual({
      bytes: Uint8Array.from([...head, ...frame, ...frame, 0x3b]),
      mime: 'image/gif',
      width: 1,
      height: 1,
      // the original is what its bytes are, not what the picker called it
      originalMime: 'image/gif',
    });
    expect(save).not.toHaveBeenCalled();
    expect(manipulate).not.toHaveBeenCalled();
  });

  it('gives a still GIF the display copy like any picture', async () => {
    const head = [...text('GIF89a'), 1, 0, 1, 0, 0, 0, 0];
    const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
    files.set('file:///a', Uint8Array.from([...head, ...frame, 0x3b]));
    files.set('file:///out', new Uint8Array([5]));
    const save = render(vp8xSave());
    const made = await compress(src('image/gif'));
    expect(manipulate).toHaveBeenCalledWith('file:///a', LOAD_OPTIONS);
    expect(save).toHaveBeenCalledWith(SAVE_OPTIONS);
    expect(made).toMatchObject({ mime: 'image/webp', originalMime: 'image/gif' });
  });

  it('keeps an animated WebP without its EXIF, but flattens a still one', async () => {
    const webp = (flags: number, ...extra: number[][]) => {
      const vp8x = [...text('VP8X'), 10, 0, 0, 0, flags, 0, 0, 0, 2, 0, 0, 1, 0, 0];
      const body = [...text('WEBP'), ...vp8x, ...extra.flat()];
      return Uint8Array.from([...text('RIFF'), body.length, 0, 0, 0, ...body]);
    };
    const exif = [...text('EXIF'), 4, 0, 0, 0, ...text('GPS!')];
    files.set('file:///a', webp(0x02 | 0x08, exif));
    const save = render(vp8xSave());
    const made = await compress(src('image/webp'));
    expect(made?.bytes).toEqual(webp(0x02));
    expect(made).toMatchObject({ mime: 'image/webp', width: 3, height: 2 });
    expect(save).not.toHaveBeenCalled();
    files.set('file:///a', webp(0x10));
    files.set('file:///out', new Uint8Array([9]));
    await compress(src('image/webp'));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('trusts the bytes, not the picker: a file that is no picture is refused', async () => {
    files.set('file:///a', Uint8Array.from(text('<html>not a picture, whatever the picker says')));
    render();
    expect(await compress(src('image/jpeg'))).toBeNull();
    expect(manipulate).not.toHaveBeenCalled();
  });

  it('is null when the phone cannot decode the file', async () => {
    manipulate.mockReturnValue({
      renderAsync: async () => {
        throw new Error('cannot decode');
      },
    });
    files.set('file:///a', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    expect(await compress(src('image/jpeg'))).toBeNull();
  });
});
