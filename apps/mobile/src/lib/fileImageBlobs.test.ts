import { describe, expect, it } from 'vitest';
import type { PendingImage } from '@cache/core';
import { createFileImageBlobs, type FileOps } from './fileImageBlobs';

function fakeFs(): FileOps & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    read: async (p) => files.get(p) ?? null,
    write: async (p, b) => void files.set(p, b),
    exists: async (p) => files.has(p),
    remove: async (p) => {
      for (const k of [...files.keys()]) if (k === p || k.startsWith(`${p}/`)) files.delete(k);
    },
    list: async (p) => {
      const base = p ? `${p}/` : '';
      return [
        ...new Set(
          [...files.keys()]
            .filter((k) => k.startsWith(base))
            .map((k) => k.slice(base.length).split('/')[0]!),
        ),
      ];
    },
  };
}

const pending = (id: string): PendingImage => ({
  id,
  parent: { kind: 'note', id: 'n' },
  mime: 'image/webp',
  width: 2,
  height: 1,
  bytes: 3,
  originalMime: 'image/png',
  originalBytes: 9,
  originalName: 'a.png',
});

describe('file image blobs', () => {
  it('keeps both kinds apart with their types', async () => {
    const blobs = createFileImageBlobs(fakeFs());
    await blobs.put('a', 'display', { bytes: new Uint8Array([1]), mime: 'image/webp' });
    await blobs.put('a', 'original', { bytes: new Uint8Array([2, 3]), mime: 'image/png' });
    expect(await blobs.get('a', 'display')).toEqual({
      bytes: new Uint8Array([1]),
      mime: 'image/webp',
    });
    expect((await blobs.get('a', 'original'))?.mime).toBe('image/png');
    expect(await blobs.get('b', 'display')).toBeNull();
    expect(await blobs.has('a', 'original')).toBe(true);
  });

  it('lists the ids that have a kind, and drops one kind alone', async () => {
    const blobs = createFileImageBlobs(fakeFs());
    await blobs.put('a', 'display', { bytes: new Uint8Array([1]), mime: 'image/webp' });
    await blobs.put('a', 'original', { bytes: new Uint8Array([1]), mime: 'image/png' });
    await blobs.put('b', 'display', { bytes: new Uint8Array([1]), mime: 'image/webp' });
    expect((await blobs.ids('display')).sort()).toEqual(['a', 'b']);
    await blobs.deleteKind('a', 'original');
    expect(await blobs.ids('original')).toEqual([]);
    expect(await blobs.has('a', 'display')).toBe(true);
  });

  it('treats bytes without their type marker as not there', async () => {
    const fs = fakeFs();
    const blobs = createFileImageBlobs(fs);
    fs.files.set('a/display', new Uint8Array([1]));
    expect(await blobs.get('a', 'display')).toBeNull();
    expect(await blobs.ids('display')).toEqual([]);
  });

  it('keeps pending records and removes everything of an image with delete', async () => {
    const blobs = createFileImageBlobs(fakeFs());
    await blobs.put('a', 'display', { bytes: new Uint8Array([1]), mime: 'image/webp' });
    await blobs.putPending(pending('a'));
    await blobs.putPending(pending('b'));
    expect((await blobs.listPending()).map((p) => p.id).sort()).toEqual(['a', 'b']);
    await blobs.deletePending('b');
    expect((await blobs.listPending()).map((p) => p.id)).toEqual(['a']);
    await blobs.delete('a');
    expect(await blobs.listPending()).toEqual([]);
    expect(await blobs.get('a', 'display')).toBeNull();
  });

  it('drops a pending record that was cut short', async () => {
    const fs = fakeFs();
    fs.files.set('a/pending.json', new TextEncoder().encode('{"id":'));
    const blobs = createFileImageBlobs(fs);
    expect(await blobs.listPending()).toEqual([]);
    expect(fs.files.size).toBe(0);
  });
});
