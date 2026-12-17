import { describe, expect, it, vi } from 'vitest';
import type { PendingImage } from '@cache/core';
import type { Prepared } from './addImages';
import { stageBatch, type BatchDeps } from './stageBatch';

const prepared = (n: number): Prepared => ({
  src: {
    uri: `file:///pick/${n}`,
    mimeType: 'image/jpeg',
    size: 3,
    name: null,
    width: 4,
    height: 3,
  },
  display: {
    bytes: new Uint8Array([n]),
    mime: 'image/webp',
    width: 4,
    height: 3,
    originalMime: 'image/png',
  },
  at: n,
});

function deps(over: Partial<BatchDeps> = {}) {
  let n = 0;
  const log: string[] = [];
  const d: BatchDeps = {
    live: () => true,
    current: () => 'cap-1',
    newId: () => `img-${++n}`,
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
    await stageBatch([prepared(1), prepared(2)], 'cap-1', d);
    expect(log).toEqual(['put img-1 cap-1', 'show img-1', 'put img-2 cap-1', 'show img-2']);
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
    await stageBatch([prepared(1), prepared(2)], 'cap-1', d);
    expect(log).toEqual(['show img-1', 'late img-2 cap-1']);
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
    await stageBatch([prepared(1), prepared(2)], 'cap-1', d);
    expect(log).toEqual(['put img-1 cap-1', 'drop img-1']);
    // the picker's files go either way
    expect(d.done).toHaveBeenCalledTimes(2);
  });

  it("keeps the original as the type its bytes are, not the picker's", async () => {
    const put = vi.fn(async (pic: { id: string }) => ({ id: pic.id }) as PendingImage);
    const { d } = deps({ put });
    await stageBatch([prepared(1)], 'cap-1', d);
    expect(put.mock.calls[0]?.[0]).toMatchObject({ original: { mime: 'image/png' } });
  });
});
