import { Directory, File, Paths } from 'expo-file-system';
import { saveToLibraryAsync } from 'expo-media-library/legacy';
import type { PictureSaver } from '../features/images/saveOriginal';

/**
 * Pictures go to the phone's gallery with a save only: Android 10+ asks for nothing to add a
 * picture, and Cache never reads the gallery (READ_MEDIA_* are blocked in the manifest).
 */
export const savePicture: PictureSaver = {
  async put(name, bytes) {
    // its own folder, so two pictures with one name never meet
    const dir = new Directory(Paths.cache, `save-${Date.now()}`);
    dir.create({ intermediates: true });
    const file = new File(dir, name);
    file.create({ overwrite: true });
    file.write(bytes);
    return file.uri;
  },
  keep: (uri) => saveToLibraryAsync(uri),
  drop(uri) {
    try {
      new Directory(new File(uri).parentDirectory.uri).delete();
    } catch {
      // the cache folder is cleared by Android when it needs the room
    }
  },
};
