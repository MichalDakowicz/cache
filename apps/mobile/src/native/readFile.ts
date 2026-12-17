import { File } from 'expo-file-system';

/** A file of the app's own folders, whole. */
export const readBytes = (uri: string): Promise<Uint8Array> => new File(uri).bytes();

/** The first `length` bytes: enough to tell a still picture from an animated one. */
export function readHead(uri: string, length: number): Uint8Array {
  const handle = new File(uri).open();
  try {
    return handle.readBytesSync(length);
  } finally {
    handle.close();
  }
}

export const fileSize = (uri: string): number => new File(uri).size;
