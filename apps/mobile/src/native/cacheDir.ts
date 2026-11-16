import { Directory, Paths } from 'expo-file-system';

/** Empties the app's cache directory: nothing a request or a library left there outlives a wipe. */
export function wipeCacheDir(): void {
  try {
    new Directory(Paths.cache).list().forEach((entry) => {
      try {
        entry.delete();
      } catch {
        /* one stuck file must not keep the rest */
      }
    });
  } catch {
    /* no cache directory */
  }
}
