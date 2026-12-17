import {
  keepCreatePatch,
  randomUuid,
  removeImage,
  serializeImageToken,
  type ImportNote,
  type KeepImage,
  type SyncEngine,
} from '@cache/core';
import { addImages } from '../images/addImages';

/** Each text once: a whole import that cannot store says so one time. */
export function onceEach(say: (text: string) => void): (text: string) => void {
  const said = new Set<string>();
  return (text) => {
    if (!said.has(text)) say(text);
    said.add(text);
  };
}

export type ReadPicture = (img: KeepImage) => Promise<Uint8Array | null>;

/**
 * Creates one note of pictures: the note first, with its header lines, then its pictures one at
 * a time so only the one in hand sits in memory. A picture that cannot be read or stored loses
 * its line; a note left with nothing is removed. `kept` is false then; `failed` says a picture that
 * was read could not be added, which addImages has already told the person.
 */
export async function createWithPictures(
  engine: Pick<SyncEngine, 'create' | 'update' | 'remove'>,
  note: ImportNote,
  place: Record<string, unknown>,
  read: ReadPicture,
  say?: (text: string) => void,
): Promise<{ kept: boolean; failed: boolean }> {
  const noteId = randomUuid();
  const pictures = note.images.map((img) => ({ img, id: randomUuid() }));
  const head = pictures.map(({ id }) => serializeImageToken({ id, place: 'header', caption: '' }));
  const body = [...head, ...(note.body ? [note.body] : [])].join('\n');
  await engine.create('notes', { ...keepCreatePatch(note), ...place, body }, noteId);

  const lost: string[] = [];
  let failed = false;
  for (const { img, id } of pictures) {
    const bytes = await read(img);
    const added = bytes
      ? await addImages(
          [new File([bytes as Uint8Array<ArrayBuffer>], img.name, { type: img.mime })],
          { kind: 'note', id: noteId },
          [id],
          say,
        )
      : [];
    if (!added.length) lost.push(id);
    if (bytes && !added.length) failed = true;
  }
  if (!lost.length) return { kept: true, failed };
  const left = lost.reduce(removeImage, body);
  if (left.trim()) await engine.update('notes', noteId, { body: left, updated_at: note.updatedAt });
  else await engine.remove('notes', noteId);
  return { kept: !!left.trim(), failed };
}
