import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as core from '@cache/core';

vi.mock('../../ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('./compress', () => ({ compress: vi.fn() }));
const deleted: string[] = [];
vi.mock('../../native/cacheDir', () => ({ deleteCacheFile: (u: string) => deleted.push(u) }));
vi.mock('../../native/readFile', () => ({ readBytes: vi.fn(async () => new Uint8Array([5])) }));
vi.mock('@cache/core', async (load) => ({
  ...(await load<typeof core>()),
  imagePipeline: vi.fn(),
}));

let signedIn = true;
vi.mock('../sync/syncInstance', () => ({
  sessionGuard: () => {
    const mine = signedIn;
    return () => mine && signedIn;
  },
}));

import { compress } from './compress';
import { addImages, refused } from './addImages';
import type { PickedImage } from './types';

const pic = (mimeType: string, size = 100): PickedImage => ({
  uri: `file:///${mimeType}-${size}`,
  mimeType,
  size,
  name: 'a.png',
});
const say = vi.fn();
const parent = { kind: 'note', id: 'n' } as const;
const display = {
  bytes: new Uint8Array([1]),
  mime: 'image/webp',
  width: 2,
  height: 1,
  originalMime: 'image/png',
};

describe('adding pictures', () => {
  beforeEach(() => {
    say.mockReset();
    deleted.length = 0;
    signedIn = true;
    vi.mocked(compress).mockReset();
  });

  it('refuses a big file and a non-image, each with its words, and deletes their copies', async () => {
    expect(refused(pic('image/png', 26 * 1024 * 1024), say)).toBe(true);
    expect(say).toHaveBeenLastCalledWith('Too big — 25 MB at most');
    expect(refused(pic('application/pdf'), say)).toBe(true);
    expect(say).toHaveBeenLastCalledWith("Can't use this file — images only");
    expect(refused(pic('image/heic'), say)).toBe(false);
    expect(await addImages([pic('application/pdf')], parent, undefined, say)).toEqual([]);
    expect(compress).not.toHaveBeenCalled();
    expect(deleted).toEqual(['file:///application/pdf-100']);
  });

  it('says a picture the phone cannot decode is not an image', async () => {
    vi.mocked(compress).mockResolvedValue(null);
    expect(await addImages([pic('image/heic')], parent, undefined, say)).toEqual([]);
    expect(say).toHaveBeenCalledWith("Can't use this file — images only");
  });

  it('stores both copies and gives back the ids in order', async () => {
    vi.mocked(compress).mockResolvedValue(display);
    const addImage = vi.fn().mockResolvedValue(undefined);
    vi.mocked(core.imagePipeline).mockReturnValue({ addImage } as unknown as core.ImagePipeline);
    const ids = await addImages([pic('image/png'), pic('image/jpeg')], parent, ['x', 'y'], say);
    expect(ids).toEqual(['x', 'y']);
    expect(addImage.mock.calls[0]![0]).toMatchObject({
      id: 'x',
      parent,
      originalName: 'a.png',
      display: { mime: 'image/webp' },
      original: { mime: 'image/png', bytes: new Uint8Array([5]) },
    });
    expect(deleted).toHaveLength(2);
  });

  it('stores the original with the type its bytes are, not the one the picker gave', async () => {
    vi.mocked(compress).mockResolvedValue({ ...display, originalMime: 'image/jpeg' });
    const addImage = vi.fn().mockResolvedValue(undefined);
    vi.mocked(core.imagePipeline).mockReturnValue({ addImage } as unknown as core.ImagePipeline);
    expect(await addImages([pic('image/png')], parent, ['x'], say)).toEqual(['x']);
    expect(addImage.mock.calls[0]![0]).toMatchObject({
      id: 'x',
      original: { mime: 'image/jpeg' },
    });
  });

  it('says when the phone could not keep it, and leaves it out', async () => {
    vi.mocked(compress).mockResolvedValue(display);
    vi.mocked(core.imagePipeline).mockReturnValue({
      addImage: vi.fn().mockRejectedValue(new Error('disk full')),
    } as unknown as core.ImagePipeline);
    expect(await addImages([pic('image/png')], parent, undefined, say)).toEqual([]);
    expect(say).toHaveBeenCalledWith("Couldn't save the image");
    expect(deleted).toHaveLength(1);
  });

  it('says nothing and adds nothing for a pick whose sign-in ended while it was compressing', async () => {
    const addImage = vi.fn().mockResolvedValue(undefined);
    vi.mocked(core.imagePipeline).mockReturnValue({ addImage } as unknown as core.ImagePipeline);
    vi.mocked(compress).mockImplementation(async () => {
      signedIn = false;
      return display;
    });
    expect(await addImages([pic('image/png')], parent, undefined, say)).toEqual([]);
    expect(addImage).not.toHaveBeenCalled();
    expect(say).not.toHaveBeenCalled();
    expect(deleted).toHaveLength(1);
  });

  it('says nothing when the pipeline refuses because the sign-in ended mid-store', async () => {
    vi.mocked(compress).mockResolvedValue(display);
    vi.mocked(core.imagePipeline).mockReturnValue({
      addImage: vi.fn().mockImplementation(async () => {
        signedIn = false;
        throw new Error('Images are stopped');
      }),
    } as unknown as core.ImagePipeline);
    expect(await addImages([pic('image/png')], parent, undefined, say)).toEqual([]);
    expect(say).not.toHaveBeenCalled();
    expect(deleted).toHaveLength(1);
  });
});
