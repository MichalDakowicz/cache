import type { ImageBlobStore, ImageKind, PendingImage } from '@cache/core';

/** Files under one folder, by path relative to it; the phone's file system behind a few calls. */
export interface FileOps {
  read(path: string): Promise<Uint8Array | null>;
  write(path: string, bytes: Uint8Array): Promise<void>;
  exists(path: string): Promise<boolean>;
  /** A file or a folder with all in it; missing is fine. */
  remove(path: string): Promise<void>;
  /** Names in a folder; empty when it is missing. */
  list(path: string): Promise<string[]>;
}

const text = new TextEncoder();
const PENDING = 'pending.json';
const mimeFile = (id: string, kind: ImageKind) => `${id}/${kind}.mime`;
const dataFile = (id: string, kind: ImageKind) => `${id}/${kind}`;

/**
 * Image files as plain files, one folder per image: `<id>/display`, `<id>/original` (each with a
 * `.mime` beside it, written last, so a file without one is a write that never finished) and
 * `<id>/pending.json` while the image is not on the server.
 */
export function createFileImageBlobs(fs: FileOps): ImageBlobStore {
  const hasKind = (id: string, kind: ImageKind) => fs.exists(mimeFile(id, kind));
  return {
    async put(id, kind, { bytes, mime }) {
      await fs.write(dataFile(id, kind), bytes);
      await fs.write(mimeFile(id, kind), text.encode(mime));
    },
    async get(id, kind) {
      const mime = await fs.read(mimeFile(id, kind));
      const bytes = mime && (await fs.read(dataFile(id, kind)));
      return mime && bytes ? { bytes, mime: new TextDecoder().decode(mime) } : null;
    },
    has: hasKind,
    async ids(kind) {
      const all = await fs.list('');
      const have = await Promise.all(all.map((id) => hasKind(id, kind)));
      return all.filter((_, i) => have[i]);
    },
    delete: (id) => fs.remove(id),
    async deleteKind(id, kind) {
      // the marker first: a half-removed file is then "not here", never a file with no type
      await fs.remove(mimeFile(id, kind));
      await fs.remove(dataFile(id, kind));
    },
    putPending: (p) => fs.write(`${p.id}/${PENDING}`, text.encode(JSON.stringify(p))),
    async listPending() {
      const found: PendingImage[] = [];
      for (const id of await fs.list('')) {
        const raw = await fs.read(`${id}/${PENDING}`);
        if (!raw) continue;
        try {
          found.push(JSON.parse(new TextDecoder().decode(raw)) as PendingImage);
        } catch {
          // a record cut short by a kill: the image is lost, the folder is not left behind
          await fs.remove(id);
        }
      }
      return found;
    },
    deletePending: (id) => fs.remove(`${id}/${PENDING}`),
  };
}
