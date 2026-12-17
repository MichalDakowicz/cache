import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { requestPermissionsAsync, saveToLibraryAsync } from 'expo-media-library/legacy';
import type { PictureSaver } from '../features/images/saveOriginal';

/**
 * Pictures go to the phone's gallery with a save only. Cache never reads the gallery (READ_*
 * permissions are blocked in the manifest); Android 12 and older still want the write-only grant
 * (the library's own manifest limits it to API 32), Android 13+ asks for nothing.
 */
const LEGACY_WRITE_LAST_API = 32;

async function allowed(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) > LEGACY_WRITE_LAST_API) return true;
  return (await requestPermissionsAsync(true)).granted;
}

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
  async keep(uri) {
    if (!(await allowed())) throw new Error('write grant refused');
    await saveToLibraryAsync(uri);
  },
  drop(uri) {
    try {
      new Directory(new File(uri).parentDirectory.uri).delete();
    } catch {
      // the cache folder is cleared by Android when it needs the room
    }
  },
};
