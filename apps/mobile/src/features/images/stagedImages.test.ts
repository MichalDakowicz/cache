import { describe, expect, it } from 'vitest';
import { createFileImageBlobs, type FileOps } from '../../lib/fileImageBlobs';
import { captureIdOf, draftToKeep, lostLines } from '../../lib/captureStage';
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

describe('a capture killed while it is saved', () => {
  // the restart reads the draft, picks the capture's id and settles the staged files as useCapture does
  const restart = async (
    s: ReturnType<typeof setup>,
    stored: Parameters<typeof captureIdOf>[0],
    notes: Set<string>,
  ) => ({
    id: captureIdOf(stored, 'fresh'),
    found: await s.staged.settle(new Set(stored ? [A] : []), async (id) => notes.has(id)),
  });

  it('before the create: the draft comes back under the same id, with its picture', async () => {
    const s = setup();
    await s.staged.put(picture(A), 'cap-1');
    // the first start after a kill keeps the capture's id from its draft
    const first = await restart(
      s,
      { title: '', body: line(A), pinned: false, id: 'cap-1' },
      new Set(),
    );
    expect(first.id).toBe('cap-1');
    expect(first.found.restored.map((p) => p.id)).toEqual([A]);
    // saving began (the draft names the note), then a second kill before the create landed
    const claimed = await s.staged.adopt(first.found.restored, first.id);
    const stored = { title: '', body: line(A), pinned: false, id: 'cap-1', noteId: first.id };
    const second = await restart(s, stored, new Set());
    expect(second.id).toBe('cap-1');
    expect(second.found.restored).toEqual(claimed);
  });

  it('after the create, before the hand-over: the picture goes to the note it was saved with', async () => {
    const s = setup();
    // staged under an earlier capture id (a draft restored before ids were kept, or merged text)
    const record = await s.staged.put(picture(A), 'old-capture');
    await s.staged.adopt([record], 'note-1');
    const stored = { title: '', body: line(A), pinned: false, noteId: 'note-1' };
    const { found } = await restart(s, stored, new Set(['note-1']));
    expect(found.queue.map((p) => p.parent.id)).toEqual(['note-1']);
    expect(found.restored).toEqual([]);
  });

  it('keeps files whose note cannot be looked up now, for the next start', async () => {
    const s = setup();
    await s.staged.put(picture(A), 'note-1');
    const found = await s.staged.settle(new Set(), async () => {
      throw new Error('copy not open');
    });
    expect(found).toEqual({ restored: [], queue: [] });
    expect(await s.store.has(A, 'display')).toBe(true);
  });
});

describe('a capture that became a doc', () => {
  it('waits for the doc after a kill, then goes to the pipeline under it', async () => {
    const s = setup();
    await s.staged.adopt([await s.staged.put(picture(A), 'cap-1')], 'doc-1', 'doc');
    // still only a new-doc draft: neither handed over nor deleted
    expect(await s.staged.settle(new Set(), async () => null)).toEqual({ restored: [], queue: [] });
    const { queue } = await s.staged.settle(
      new Set(),
      async (id, kind) => kind === 'doc' && id === 'doc-1',
    );
    const parents: unknown[] = [];
    await s.staged.handOver(queue, 'doc-1', async (img) => void parents.push(img.parent));
    expect(parents).toEqual([{ kind: 'doc', id: 'doc-1' }]);
    expect(await s.store.listPending()).toEqual([]);
  });
});

describe('handing pictures over', () => {
  it('keeps a picture the pipeline could not store, for the next start', async () => {
    const s = setup();
    const a = await s.staged.put(picture(A), 'note-1');
    const b = await s.staged.put(picture(B), 'note-1');
    const result = await s.staged.handOver([a, b], 'note-1', async (img) => {
      if (img.id === A) throw new Error('disk full');
    });
    expect(result).toEqual({ added: [B], gone: [], failed: [A] });
    expect(await s.store.has(A, 'original')).toBe(true);
    expect((await s.store.listPending()).map((p) => p.id)).toEqual([A]);
    expect(await s.store.has(B, 'display')).toBe(false);
  });

  it('lets go of a picture whose files are gone, so its line can go too', async () => {
    const s = setup();
    const a = await s.staged.put(picture(A), 'note-1');
    await s.store.deleteKind(A, 'display');
    expect(await s.staged.handOver([a], 'note-1', async () => undefined)).toEqual({
      added: [],
      gone: [A],
      failed: [],
    });
    expect(await s.store.listPending()).toEqual([]);
  });
});

describe('capture draft with pictures', () => {
  it('keeps the picture lines, so a picture alone is a draft', () => {
    expect(draftToKeep('', line(A), false, 'c1')).toEqual({
      title: '',
      body: line(A),
      pinned: false,
      id: 'c1',
    });
    expect(draftToKeep('t', `x\n${line(A)}`, true, 'c1')?.body).toContain('cache-image:');
    expect(draftToKeep('  ', '', false, 'c1')).toBeNull();
  });

  it('names the lines that lost their files', () => {
    expect(lostLines(`${line(A)}\n${line(B)}`, new Set([B]))).toEqual([A]);
  });
});
