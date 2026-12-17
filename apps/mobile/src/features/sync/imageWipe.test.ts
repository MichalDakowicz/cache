import { describe, expect, it, vi } from 'vitest';

vi.mock('../../native/cacheDir', () => ({ clearPastedImages: () => true }));
vi.mock('../../native/imageBlobs', () => ({ wipeImageBlobs: () => true }));

const { wipeImagesAfter } = await import('./imageWipe');

describe('the image wipe of a sign-out', () => {
  it('waits for the stopped pipeline, then removes the files, again while one is stuck', async () => {
    const order: string[] = [];
    let finish = () => undefined as void;
    const pipe = {
      idle: () => new Promise<void>((r) => (finish = r)).then(() => void order.push('idle')),
    };
    let stuck = 2;
    const done = wipeImagesAfter(pipe as never, () => {
      order.push('wipe');
      return --stuck < 0;
    });
    await new Promise((r) => setTimeout(r, 5));
    expect(order).toEqual([]);
    // a download that resolved after the sign-out has dropped its bytes; only now do the files go
    finish();
    await done;
    expect(order).toEqual(['idle', 'wipe', 'wipe', 'wipe']);
  });
});
