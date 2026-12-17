import { describe, expect, it } from 'vitest';
import { createFileImageBlobs, type FileOps } from '../../lib/fileImageBlobs';
import { draftToKeep, lostLines } from '../../lib/captureStage';
import { createStagedImages, type StagedPicture } from './stagedImages';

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

const A = '0f8e1c2a-0000-4000-8000-00000000000a';
const B = '0f8e1c2a-0000-4000-8000-00000000000b';
const line = (id: string) => `![](cache-image:${id})`;
const picture = (id: string): StagedPicture => ({
  id,
  width: 4,
  height: 3,
  name: 'p.jpg',
  display: { bytes: new Uint8Array([1, 2]), mime: 'image/webp' },
  original: { bytes: new Uint8Array([3, 4, 5]), mime: 'image/jpeg' },
});

function setup() {
  const stagedFs = fakeFs();
  const staged = createFileImageBlobs(stagedFs);
  const main = createFileImageBlobs(fakeFs());
  return { staged: createStagedImages(staged), store: staged, main, stagedFs };
}

describe('pictures waiting in the capture bar', () => {
  it('are kept as files at once, and never in the upload queue of the image store', async () => {
    const { staged, store, main } = setup();
    const record = await staged.put(picture(A), 'note-1');
    expect(record.parent).toEqual({ kind: 'note', id: 'note-1' });
    expect(await store.has(A, 'display')).toBe(true);
    expect(await store.has(A, 'original')).toBe(true);
    // nothing the pipeline would try to upload before the note exists
    expect(await main.listPending()).toEqual([]);
    expect(await main.ids('display')).toEqual([]);
  });

  it('hand over their files under the note once it is created', async () => {
    const { staged } = setup();
    const record = await staged.put(picture(A), 'note-1');
    const img = await staged.load(record, 'note-9');
    expect(img?.parent).toEqual({ kind: 'note', id: 'note-9' });
    expect(img?.display.bytes).toEqual(new Uint8Array([1, 2]));
    expect(img?.originalName).toBe('p.jpg');
  });

  it('are deleted, files and record, when the bar is discarded', async () => {
    const { staged, store, stagedFs } = setup();
    await staged.put(picture(A), 'note-1');
    await staged.discard(A);
    expect(await store.listPending()).toEqual([]);
    expect([...stagedFs.files.keys()]).toEqual([]);
  });

  it('come back after a restart: kept for the draft that names them, handed over when their note exists, the rest deleted', async () => {
    const { staged, store } = setup();
    await staged.put(picture(A), 'old-capture');
    await staged.put(picture(B), 'saved-note');
    await staged.put(picture('c'), 'old-capture');
    // a kill before the record was written
    await store.put('stray', 'display', { bytes: new Uint8Array([9]), mime: 'image/webp' });
    const found = await staged.settle(new Set([A]), async (id) => id === 'saved-note');
    expect(found.restored.map((p) => p.id)).toEqual([A]);
    expect(found.queue.map((p) => p.id)).toEqual([B]);
    expect((await store.listPending()).map((p) => p.id).sort()).toEqual([A, B]);
    expect(await store.has('c', 'display')).toBe(false);
    expect(await store.has('stray', 'display')).toBe(false);
  });
});

describe('capture draft with pictures', () => {
  it('keeps the picture lines, so a picture alone is a draft', () => {
    expect(draftToKeep('', line(A), false)).toEqual({ title: '', body: line(A), pinned: false });
    expect(draftToKeep('t', `x\n${line(A)}`, true)?.body).toContain('cache-image:');
    expect(draftToKeep('  ', '', false)).toBeNull();
  });

  it('names the lines that lost their files', () => {
    expect(lostLines(`${line(A)}\n${line(B)}`, new Set([B]))).toEqual([A]);
  });
});
