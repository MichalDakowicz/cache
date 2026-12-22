import type { ImageBlobStore, ImageBytes, NewImage, PendingImage } from '@cache/core';

type ParentKind = PendingImage['parent']['kind'];

/** A picture prepared for a note that is not saved yet. */
export interface StagedPicture {
  id: string;
  width: number;
  height: number;
  name: string | null;
  display: ImageBytes;
  original: ImageBytes;
}

/** Pictures another surface is writing or saving now (the share card): a start's sweep leaves them. */
const held = new Set<string>();
export const holdStaged = (id: string): void => void held.add(id);
export const releaseStaged = (id: string): void => void held.delete(id);

/**
 * Pictures waiting in the capture bar, kept as files of their own (never in the sync's image
 * store and never in its upload queue): the note they belong to does not exist yet, and an upload
 * of a picture whose parent is missing is thrown away. They go to the pipeline once the note is
 * created, and are deleted if the bar is discarded.
 */
export function createStagedImages(store: ImageBlobStore) {
  const meta = (p: StagedPicture, parent: string): PendingImage => ({
    id: p.id,
    parent: { kind: 'note', id: parent },
    mime: p.display.mime,
    width: p.width,
    height: p.height,
    bytes: p.display.bytes.byteLength,
    originalMime: p.original.mime,
    originalBytes: p.original.bytes.byteLength,
    originalName: p.name,
  });

  async function load(p: PendingImage, parent: string): Promise<NewImage | null> {
    const [display, original] = await Promise.all([
      store.get(p.id, 'display'),
      store.get(p.id, 'original'),
    ]);
    if (!display || !original) return null;
    return {
      id: p.id,
      parent: { ...p.parent, id: parent },
      width: p.width,
      height: p.height,
      originalName: p.originalName,
      display,
      original,
    };
  }

  return {
    /** The record goes last: a kill before it leaves files no record names, swept on the next start. */
    async put(p: StagedPicture, parent: string): Promise<PendingImage> {
      await store.put(p.id, 'original', p.original);
      await store.put(p.id, 'display', p.display);
      const record = meta(p, parent);
      await store.putPending(record);
      return record;
    },
    discard: (id: string): Promise<void> => store.delete(id),
    /**
     * The pictures name the note (or doc) they are saved with before it is created, whatever capture they
     * were picked in: a kill after the create finds them under it and hands them over.
     */
    async adopt(
      records: PendingImage[],
      parent: string,
      kind: ParentKind = 'note',
    ): Promise<PendingImage[]> {
      const named = records.map((r) => ({ ...r, parent: { kind, id: parent } }));
      for (const r of named) await store.putPending(r);
      return named;
    },
    /** The picture as the pipeline takes it, under its note; null when its files are gone. */
    load,
    /**
     * Hands pictures to the pipeline (`add`) under the note `parent`. Each staged file stays until
     * `add` has stored it: one that fails stays, to be tried again on the next start (`failed`);
     * one whose files are gone goes (`gone`: its line goes too).
     */
    async handOver(records: PendingImage[], parent: string, add: (img: NewImage) => Promise<void>) {
      const added: string[] = [];
      const gone: string[] = [];
      const failed: string[] = [];
      for (const rec of records) {
        try {
          const img = await load(rec, parent);
          if (img) await add(img);
          (img ? added : gone).push(rec.id);
        } catch {
          failed.push(rec.id);
          continue;
        }
        await store.delete(rec.id).catch(() => undefined);
      }
      return { added, gone, failed };
    },
    /**
     * What a start finds: pictures whose note was created before the app died (`queue`: hand them
     * to the pipeline), pictures whose line is in the restored draft (`restored`: show them
     * again), and the rest, which go. One whose parent cannot be told now (null) stays for next
     * time, and so does one in `keep` (a waiting share card's).
     */
    async settle(
      wanted: ReadonlySet<string>,
      stored: (id: string, kind: ParentKind) => Promise<boolean | null>,
      keep: ReadonlySet<string> = new Set(),
    ): Promise<{ restored: PendingImage[]; queue: PendingImage[] }> {
      const records = (await store.listPending()).filter((r) => !held.has(r.id));
      const named = new Set(records.map((r) => r.id));
      const strays = [...(await store.ids('display')), ...(await store.ids('original'))];
      for (const id of new Set(strays)) if (!named.has(id) && !held.has(id)) await store.delete(id);
      const restored: PendingImage[] = [];
      const queue: PendingImage[] = [];
      for (const r of records) {
        const exists = await stored(r.parent.id, r.parent.kind).catch(() => null);
        if (exists === null) continue;
        if (exists) queue.push(r);
        else if (wanted.has(r.id)) restored.push(r);
        else if (!keep.has(r.id)) await store.delete(r.id);
      }
      return { restored, queue };
    },
  };
}
