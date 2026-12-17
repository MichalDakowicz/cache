import { describe, expect, it, vi } from 'vitest';
import type { PendingImage } from '@cache/core';
import type { Prepared } from './addImages';
import type { PickedImage } from './types';
import { stageBatch, type BatchDeps } from './stageBatch';

const pick = (n: number): PickedImage => ({
  uri: `file:///pick/${n}`,
  mimeType: 'image/jpeg',
  size: 3,
  name: null,
  width: 4,
  height: 3,
});

const prepared = (src: PickedImage): Prepared => ({
  src,
  display: {
    bytes: new Uint8Array([1]),
    mime: 'image/webp',
    width: 4,
    height: 3,
    originalMime: 'image/png',
  },
  at: 0,
});

function deps(over: Partial<BatchDeps> = {}) {
  let n = 0;
  const log: string[] = [];
  const d: BatchDeps = {
    live: () => true,
    current: () => 'cap-1',
    newId: () => `img-${++n}`,
    prepare: async (src) => {
      log.push(`prepare ${src.uri.slice(-1)}`);
      return prepared(src);
    },
    read: async () => new Uint8Array([9]),
    put: async (pic, owner) => {
      log.push(`put ${pic.id} ${owner}`);
      return { id: pic.id, parent: { kind: 'note', id: owner } } as PendingImage;
    },
    show: (id) => void log.push(`show ${id}`),
    late: (owner, id) => void log.push(`late ${id} ${owner}`),
    drop: (id) => void log.push(`drop ${id}`),
    fail: vi.fn(),
    done: vi.fn(),
    ...over,
  };
  return { d, log };
}

describe('a batch of capture pictures', () => {
  it('puts each line in as soon as its file is kept, not after the batch', async () => {
    const { d, log } = deps();
    await stageBatch([pick(1), pick(2)], 'cap-1', d);
    // each is prepared only once the one before is kept: one display copy in memory at a time
    expect(log).toEqual([
      'prepare 1',
      'put img-1 cap-1',
      'show img-1',
      'prepare 2',
      'put img-2 cap-1',
      'show img-2',
    ]);
    expect(d.done).toHaveBeenCalledTimes(2);
  });

  it('stays with the capture it was picked in when that one is finished meanwhile', async () => {
    let current = 'cap-1';
    const { d, log } = deps({
      current: () => current,
      put: async (pic, owner) => {
        // the bar is saved while the second picture is being kept
        if (pic.id === 'img-2') current = 'cap-2';
        return { id: pic.id, parent: { kind: 'note', id: owner } } as PendingImage;
      },
    });
    await stageBatch([pick(1), pick(2)], 'cap-1', d);
    expect(log).toEqual(['prepare 1', 'show img-1', 'prepare 2', 'late img-2 cap-1']);
  });

  it('keeps nothing once the sign-in it began in has ended', async () => {
    let live = true;
    const { d, log } = deps({
      live: () => live,
      put: async (pic, owner) => {
        live = false;
        log.push(`put ${pic.id} ${owner}`);
        return { id: pic.id } as PendingImage;
      },
    });
    await stageBatch([pick(1), pick(2)], 'cap-1', d);
    // the second is not even prepared
    expect(log).toEqual(['prepare 1', 'put img-1 cap-1', 'drop img-1']);
    // the picker's files go either way
    expect(d.done).toHaveBeenCalledTimes(2);
  });

  it("keeps the original as the type its bytes are, not the picker's", async () => {
    const put = vi.fn(async (pic: { id: string }) => ({ id: pic.id }) as PendingImage);
    const { d } = deps({ put });
    await stageBatch([pick(1)], 'cap-1', d);
    expect(put.mock.calls[0]?.[0]).toMatchObject({ original: { mime: 'image/png' } });
  });

  it('skips one that cannot be an image and still lets its file go', async () => {
    const { d, log } = deps({
      prepare: async (src) => (src.uri.endsWith('1') ? null : prepared(src)),
    });
    await stageBatch([pick(1), pick(2)], 'cap-1', d);
    expect(log).toEqual(['put img-2 cap-1', 'show img-2']);
    expect(d.done).toHaveBeenCalledTimes(2);
  });
});
