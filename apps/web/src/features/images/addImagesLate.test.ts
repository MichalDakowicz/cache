// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as core from '@cache/core';
import { toast } from '../../lib/toast';
import { addImages, START_WAIT_MS } from './addImages';
import { compress } from './compress';

vi.mock('./compress', () => ({ compress: vi.fn() }));
vi.mock('../../lib/toast', () => ({ toast: vi.fn() }));
vi.mock('@cache/core', async (load) => ({
  ...(await load<typeof core>()),
  imagePipeline: vi.fn(),
  onImagePipeline: vi.fn(() => () => undefined),
}));

const file = Object.assign(new File(['x'], 'a.png', { type: 'image/png' }), {
  arrayBuffer: async () => new ArrayBuffer(1),
});
const display = { bytes: new Uint8Array([1]), mime: 'image/webp', width: 1, height: 1 };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('pictures that cannot be made or stored', () => {
  it('waits a bounded time for the pipeline, then counts as a failed save', async () => {
    vi.mocked(compress).mockResolvedValue(display);
    vi.mocked(core.imagePipeline).mockReturnValue(null);
    const done = addImages([file], { kind: 'note', id: 'n' });
    await vi.advanceTimersByTimeAsync(START_WAIT_MS + 1);
    expect(await done).toEqual([]);
    expect(toast).toHaveBeenCalledWith("Couldn't save the image");
  });

  it('waits for the pipeline once for a whole batch', async () => {
    vi.mocked(compress).mockResolvedValue(display);
    vi.mocked(core.imagePipeline).mockReturnValue(null);
    const done = addImages([file, file, file], { kind: 'note', id: 'n' });
    await vi.advanceTimersByTimeAsync(START_WAIT_MS + 1);
    expect(await done).toEqual([]);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('makes the parent only when a first picture exists', async () => {
    vi.mocked(compress).mockResolvedValue(null);
    const parent = vi.fn();
    await addImages([file], parent);
    expect(parent).not.toHaveBeenCalled();
  });

  it('says a compress that never answers is a failed save', async () => {
    vi.mocked(compress).mockRejectedValue(new Error('timed out'));
    expect(await addImages([file], { kind: 'note', id: 'n' })).toEqual([]);
    expect(toast).toHaveBeenCalledWith("Couldn't save the image");
  });
});
