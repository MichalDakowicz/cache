import { useMemo, useRef } from 'react';
import {
  findImageTokens,
  randomUuid,
  removeImage,
  type PendingImage,
  type Spot,
} from '@cache/core';
import { createStaged, lostLines } from '../../lib/captureStage';
import { markGrow } from '../../lib/growIn';
import { deleteCacheFile } from '../../native/cacheDir';
import { openStagedBlobs, stagedUri } from '../../native/imageBlobs';
import { readBytes } from '../../native/readFile';
import type { ImageSource } from '../images/AddImageSheet';
import { NOT_SAVED, prepareImages, running } from '../images/addImages';
import { pickFromGallery, takePhoto, takePendingPicks } from '../images/pickImages';
import { whenOpen } from '../images/pickGuard';
import { dropPreview, stagePreview } from '../images/previews';
import { createStagedImages } from '../images/stagedImages';
import type { PickedImage } from '../images/types';
import { toast } from '../../ui/Toast';
import { editBody } from './editBody';
import { textLine } from './noteFrame';
import { routePicks } from './pickTarget';
import { failKind, toastSaveFailure } from './saveToast';
import type { RowsEditor } from './useRowsEditor';

export interface Claimed {
  ids: string[];
  files: PendingImage[];
}

/**
 * Pictures of the note being written. It is not saved yet, so a picture is kept as files of its
 * own the moment it is added (it survives the app being killed) and shows from them; it goes to
 * the image pipeline once the note is queued (`store`), and its files go if the bar is discarded.
 */
export function useCaptureImages(editor: RowsEditor, openBar: () => void, noteId: () => string) {
  const staged = useMemo(() => createStaged<PendingImage>(), []);
  const files = useMemo(() => createStagedImages(openStagedBlobs()), []);
  const now = useRef({ editor, openBar, noteId });
  now.current = { editor, openBar, noteId };

  const show = (id: string, p: PendingImage) => {
    staged.add(id, p);
    stagePreview(id, stagedUri(id));
  };
  const drop = (id: string) => {
    dropPreview(id);
    void files.discard(id).catch(() => undefined);
  };

  /** The lines go in once Cache is open: a lock that fell during the camera keeps them until the unlock. */
  const stage = (picked: PickedImage[], at: Spot | null) =>
    whenOpen(
      () =>
        void (async () => {
          const lines: string[] = [];
          for (const { src, display } of await prepareImages(picked)) {
            const id = randomUuid();
            try {
              const original = {
                bytes: await readBytes(src.uri),
                mime: src.mimeType.toLowerCase(),
              };
              const { width, height } = display;
              const record = await files.put(
                { id, width, height, name: src.name, display, original },
                now.current.noteId(),
              );
              show(id, record);
              markGrow(id, display);
              lines.push(textLine(id));
            } catch {
              // no room on this phone: left out, like a refused file
              drop(id);
              toast(NOT_SAVED);
            } finally {
              deleteCacheFile(src.uri);
            }
          }
          if (!lines.length) return;
          now.current.openBar();
          now.current.editor.insertImages(lines, at);
        })(),
    );

  /** Hands the pictures of the saved note to the pipeline; one that cannot be stored loses its line. */
  const store = async (id: string, { ids, files: records }: Claimed): Promise<void> => {
    if (!ids.length) return;
    // the note is saved by now: a failure here must not put its text back into the bar
    try {
      const pipeline = await running();
      const added: string[] = [];
      for (const rec of records) {
        try {
          const img = await files.load(rec, id);
          if (img) {
            await pipeline.addImage(img);
            added.push(rec.id);
          }
        } catch {
          toast(NOT_SAVED);
        }
        await files.discard(rec.id).catch(() => undefined);
      }
      const lost = ids.filter((x) => !added.includes(x));
      if (lost.length) await editBody(id, (body) => lost.reduce(removeImage, body));
    } catch (e) {
      toastSaveFailure(failKind(e));
    } finally {
      ids.forEach(dropPreview);
    }
  };

  const claim = (text: string): Claimed => {
    const { ids, files: mine, dropped } = staged.claim(text);
    [...dropped.keys()].forEach(drop);
    return { ids, files: mine };
  };

  return {
    stage,
    store,
    /** The pictures the saved text holds leave with it; those it no longer holds are gone. */
    claim,
    /** The bar is emptied: its pictures' files go. */
    discardAll: () => void claim(''),
    restore: (c: Claimed) => staged.restore(c.ids, c.files),
    /**
     * After a start: pictures of a note that was created are handed over, those of the restored
     * draft show again, the rest are deleted. Returns the draft's lines that lost their files.
     */
    async revive(body: string, noteExists: (id: string) => Promise<boolean>): Promise<string[]> {
      const wanted = new Set(findImageTokens(body).map((t) => t.id));
      const { restored, queue } = await files.settle(wanted, noteExists);
      restored.forEach((p) => show(p.id, p));
      for (const rec of queue) {
        try {
          const img = await files.load(rec, rec.parent.id);
          if (img) await (await running()).addImage(img);
        } catch {
          toast(NOT_SAVED);
        }
        await files.discard(rec.id).catch(() => undefined);
      }
      const kept = new Set([...restored, ...queue].map((p) => p.id));
      return lostLines(body, kept);
    },
    choose: async (source: ImageSource) => {
      const at = now.current.editor.spot();
      stage(await (source === 'camera' ? takePhoto() : pickFromGallery()), at);
    },
    paste: (rowId: number, image: PickedImage) => stage([image], now.current.editor.spot(rowId)),
    /** Pictures that came back to an activity Android killed meanwhile. */
    takePending: () =>
      void takePendingPicks().then((p) => p.length && routePicks(p, (x) => stage(x, null))),
  };
}
