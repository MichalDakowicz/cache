import { Directory, File, Paths } from 'expo-file-system';
import type { ImageBlobStore } from '@cache/core';
import { createFileImageBlobs, type FileOps } from '../lib/fileImageBlobs';

/** Private to the app (no other app and no gallery sees it), kept until sign-out wipes it. */
const root = () => new Directory(Paths.document, 'images');

const fileAt = (path: string) => new File(root(), path);

const ops: FileOps = {
  async read(path) {
    const file = fileAt(path);
    return file.exists ? await file.bytes() : null;
  },
  async write(path, bytes) {
    const file = fileAt(path);
    file.create({ intermediates: true, overwrite: true });
    file.write(bytes);
  },
  exists: async (path) => fileAt(path).exists,
  async remove(path) {
    const at = new File(root(), path);
    const info = Paths.info(at.uri);
    if (!info.exists) return;
    (info.isDirectory ? new Directory(at.uri) : at).delete();
  },
  async list(path) {
    const dir = path ? new Directory(root(), path) : root();
    return dir.exists ? dir.list().map((entry) => entry.name) : [];
  },
};

export const openImageBlobs = (): ImageBlobStore => createFileImageBlobs(ops);

/** Every image file of this phone goes (sign-out, removing the copy). */
export function wipeImageBlobs(): void {
  try {
    const dir = root();
    if (dir.exists) dir.delete();
  } catch {
    // a stuck file: the folder is removed again by the next wipe
  }
}

/** Where the display copy of an image is on this phone, for an Image to draw. */
export const displayUri = (id: string): string => fileAt(`${id}/display`).uri;
