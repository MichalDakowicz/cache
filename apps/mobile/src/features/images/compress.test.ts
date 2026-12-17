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
    files.set('file:///out', new Uint8Array([7, 7]));
    const made = await compress(src('image/jpeg'));
    expect(manipulate).toHaveBeenCalledWith('file:///a', LOAD_OPTIONS);
    expect(save).toHaveBeenCalledWith(SAVE_OPTIONS);
    expect(made).toEqual({
      bytes: new Uint8Array([7, 7]),
      mime: 'image/webp',
      width: 2560,
      height: 1920,
    });
    expect(deleted).toEqual(['file:///out']);
  });

  it('keeps a GIF as it is, with the size the picker gave', async () => {
    files.set('file:///a', new Uint8Array([1, 2, 3]));
    const save = render();
    const made = await compress(src('image/gif', { width: 10, height: 5 }));
    expect(made).toEqual({
      bytes: new Uint8Array([1, 2, 3]),
      mime: 'image/gif',
      width: 10,
      height: 5,
    });
    expect(save).not.toHaveBeenCalled();
    expect(manipulate).not.toHaveBeenCalled();
  });

  it('keeps an animated WebP as it is, but flattens a still one', async () => {
    const webp = (flags: number) => {
      const b = new Uint8Array(32);
      b.set(new TextEncoder().encode('VP8X'), 12);
      b[20] = flags;
      return b;
    };
    files.set('file:///a', webp(0x02));
    const save = render(vi.fn().mockResolvedValue({ uri: 'file:///out', width: 1, height: 1 }));
    expect((await compress(src('image/webp', { width: 3, height: 3 })))?.mime).toBe('image/webp');
    expect(save).not.toHaveBeenCalled();
    files.set('file:///a', webp(0x10));
    files.set('file:///out', new Uint8Array([9]));
    await compress(src('image/webp'));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('is null when the phone cannot decode the file', async () => {
    manipulate.mockReturnValue({
      renderAsync: async () => {
        throw new Error('cannot decode');
      },
    });
    expect(await compress(src('image/heic'))).toBeNull();
  });
});
