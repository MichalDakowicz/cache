import { Directory, File, Paths } from 'expo-file-system';
import type { ImageBlobStore } from '@cache/core';
import { createFileImageBlobs, type FileOps } from '../lib/fileImageBlobs';

/** Private to the app (no other app and no gallery sees it), kept until sign-out wipes it. */
const root = () => new Directory(Paths.document, 'images');
/** Pictures of a note not saved yet: its own folder, so the sync's cleanup never sees them. */
const stagedRoot = () => new Directory(Paths.document, 'capture-images');

const fileAt = (path: string, base = root) => new File(base(), path);

const filesIn = (base: () => Directory): FileOps => ({
  async read(path) {
    const file = fileAt(path, base);
    return file.exists ? await file.bytes() : null;
  },
  async write(path, bytes) {
    const file = fileAt(path, base);
    file.create({ intermediates: true, overwrite: true });
    file.write(bytes);
  },
  exists: async (path) => fileAt(path, base).exists,
  async remove(path) {
    const at = fileAt(path, base);
    const info = Paths.info(at.uri);
    if (!info.exists) return;
    (info.isDirectory ? new Directory(at.uri) : at).delete();
  },
  async list(path) {
    const dir = path ? new Directory(base(), path) : base();
    return dir.exists ? dir.list().map((entry) => entry.name) : [];
  },
});

export const openImageBlobs = (): ImageBlobStore => createFileImageBlobs(filesIn(root));

/** The same kind of store for the pictures waiting in the capture bar. */
export const openStagedBlobs = (): ImageBlobStore => createFileImageBlobs(filesIn(stagedRoot));

/** Every image file of this phone goes (sign-out, removing the copy); false while one is stuck. */
export function wipeImageBlobs(): boolean {
  let gone = true;
  for (const base of [root, stagedRoot]) {
    try {
      const dir = base();
      if (dir.exists) dir.delete();
    } catch {
      gone = false;
    }
  }
  return gone;
}

/** Where the display copy of an image is on this phone, for an Image to draw. */
export const displayUri = (id: string): string => fileAt(`${id}/display`).uri;

/** Where the display copy of a picture waiting in the capture bar is. */
export const stagedUri = (id: string): string => fileAt(`${id}/display`, stagedRoot).uri;
