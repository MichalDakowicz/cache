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

/** Pictures the keyboard pasted (copied here by the paste module); false while one is stuck. */
export function clearPastedImages(): boolean {
  try {
    const dir = new Directory(Paths.cache, 'pasted-images');
    if (dir.exists) dir.delete();
    return true;
  } catch {
    return false;
  }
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
