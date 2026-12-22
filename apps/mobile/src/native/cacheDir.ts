import { Directory, File, Paths } from 'expo-file-system';

function emptyDir(dir: Directory): void {
  try {
    dir.list().forEach((entry) => {
      try {
        entry.delete();
      } catch {
        /* one stuck file must not keep the rest */
      }
    });
  } catch {
    /* no such directory */
  }
}

/** Empties the app's cache directory: nothing a request or a library left there outlives a wipe. */
export function wipeCacheDir(): void {
  emptyDir(new Directory(Paths.cache));
}

/** Removes one file the app made (a camera frame); a missing file is fine. */
export function deleteCacheFile(uri: string | undefined): void {
  if (!uri) return;
  try {
    new File(uri).delete();
  } catch {
    /* already gone */
  }
}

/**
 * Where pictures wait before they are images: the keyboard's pastes (copied by the paste module),
 * the picker's copies and the camera's shots (expo-image-picker), display copies being made, and
 * the copies of shared pictures (share-in module).
 */
const IMAGE_TEMP = ['pasted-images', 'ImagePicker', 'ImageManipulator', 'share-in'];

/** Removes every picture waiting in the cache; false while one is stuck. */
export function clearImageTemp(): boolean {
  let clear = true;
  for (const name of IMAGE_TEMP) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch {
      clear = false;
    }
  }
  return clear;
}

/** Copies of shared pictures a killed share window left behind. */
export function clearShareCopies(): void {
  emptyDir(new Directory(Paths.cache, 'share-in'));
}

/** The camera's still frames (QR scanning) live here until they are deleted. */
export function clearCameraFrames(): void {
  emptyDir(new Directory(Paths.cache, 'Camera'));
}

/** An earlier build could cache server responses here; nothing reads it any more. */
export function removeLegacyHttpCache(): void {
  try {
    const dir = new Directory(Paths.cache, 'http-cache');
    if (dir.exists) dir.delete();
  } catch {
    /* nothing to remove */
  }
}
