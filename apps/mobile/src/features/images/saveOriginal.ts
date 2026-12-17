import { originalFileName, type ImageBytes, type ImagePipeline } from '@cache/core';

/** Where a picture goes on the phone: a file of the app's cache first, then the pictures. */
export interface PictureSaver {
  put: (name: string, bytes: Uint8Array) => Promise<string>;
  keep: (uri: string) => Promise<void>;
  drop: (uri: string) => void;
}

export type SaveResult = 'saved' | 'offline' | 'missing';

/** Characters a file name cannot hold on Android's shared storage. */
const UNSAFE = /[\\/:*?"<>|]/g;

/** The name it came with, made safe, with an extension (the pictures need one to tell the type). */
export function savedName(name: string | null, mime: string): string {
  const own = originalFileName(name, mime).replace(UNSAFE, '_');
  return /\.[A-Za-z0-9]{2,5}$/.test(own) ? own : `${own}${originalFileName(null, mime).slice(5)}`;
}

/**
 * Saves the untouched original straight to the phone's pictures. It comes from the server, so
 * nothing happens offline (the sheet shows the row off too).
 */
export async function saveOriginal(
  pipeline: Pick<ImagePipeline, 'fetchOriginal' | 'originalName'>,
  id: string,
  offline: boolean,
  saver: PictureSaver,
): Promise<SaveResult> {
  if (offline) return 'offline';
  const [file, name]: [ImageBytes | null, string | null] = await Promise.all([
    pipeline.fetchOriginal(id),
    pipeline.originalName(id),
  ]);
  if (!file) return 'missing';
  const uri = await saver.put(savedName(name, file.mime), file.bytes);
  try {
    await saver.keep(uri);
  } finally {
    saver.drop(uri);
  }
  return 'saved';
}

export const SAVED = 'Saved to Pictures';
export const NOT_SAVED_ORIGINAL = "Couldn't save the original";

/** A download or save that has not ended by then is told as failed, never left silent. */
export const SAVE_LIMIT_MS = 60_000;

/** Saves the original and tells how it went: no pipeline, no space, a refused permission, a stuck or failed fetch all say the same. */
export async function saveAndSay(
  pipeline: Pick<ImagePipeline, 'fetchOriginal' | 'originalName'> | null,
  id: string,
  offline: boolean,
  saver: PictureSaver,
  say: (text: string) => void,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stuck = new Promise<'missing'>((done) => {
    timer = setTimeout(() => done('missing'), SAVE_LIMIT_MS);
  });
  const result = pipeline
    ? await Promise.race([
        saveOriginal(pipeline, id, offline, saver).catch(() => 'missing' as const),
        stuck,
      ])
    : 'missing';
  clearTimeout(timer);
  say(result === 'saved' ? SAVED : NOT_SAVED_ORIGINAL);
}
