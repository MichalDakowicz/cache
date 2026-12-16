// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import * as core from '@cache/core';
import { toast } from '../../lib/toast';
import { addImages } from './addImages';
import { compress } from './compress';

vi.mock('./compress', () => ({ compress: vi.fn() }));
vi.mock('../../lib/toast', () => ({ toast: vi.fn() }));
vi.mock('@cache/core', async (load) => ({
  ...(await load<typeof core>()),
  imagePipeline: vi.fn(),
}));

describe('a picture this device cannot store', () => {
  it('says so and is left out', async () => {
    vi.mocked(compress).mockResolvedValue({
      bytes: new Uint8Array([1]),
      mime: 'image/webp',
      width: 1,
      height: 1,
    });
    vi.mocked(core.imagePipeline).mockReturnValue({
      addImage: vi.fn().mockRejectedValue(new DOMException('full', 'QuotaExceededError')),
    } as unknown as core.ImagePipeline);
    const file = Object.assign(new File(['x'], 'a.png', { type: 'image/png' }), {
      arrayBuffer: async () => new ArrayBuffer(1),
    });
    expect(await addImages([file], { kind: 'note', id: 'n' })).toEqual([]);
    expect(toast).toHaveBeenCalledWith("Couldn't save the image");
  });
});
