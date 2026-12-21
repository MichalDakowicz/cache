import { useEffect, useMemo, useRef } from 'react';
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
import { forgetPick, keptPick, rememberPick } from '../images/pickDestination';
import { pickFromGallery, takePhoto, takePendingPicks } from '../images/pickImages';
import { whenOpen } from '../images/pickGuard';
import { isPicking } from '../images/pickState';
import { dropPreview, stagePreview } from '../images/previews';
import { stageBatch } from '../images/stageBatch';
import { createStagedImages } from '../images/stagedImages';
import { createPickRecovery } from '../images/pendingWait';
import type { PickedImage } from '../images/types';
import { sessionGuard } from '../sync/syncInstance';
import { toast } from '../../ui/Toast';
import { docStored, onDocMade } from '../docs/docPictures';
import { handToBar, mountBar } from './barHandoff';
import { editBody } from './editBody';
import { addTextLines, textLine } from './noteFrame';
import { routeRecovered, type RecoveryBar } from './pickTarget';
import { failKind, toastSaveFailure } from './saveToast';
import type { RowsEditor } from './useRowsEditor';

export interface Claimed {
  ids: string[];
  files: PendingImage[];
}

export interface CaptureParts {
  editor: RowsEditor;
  openBar: () => void;
  /** The id of the capture now in the bar (its note-to-be). */
  noteId: () => string;
  /** Writes the draft now, so a picture's line is kept with its file. */
  keep: () => void;
  /** Whether the capture `id` that was finished became a note. */
  saved: (id: string) => Promise<boolean>;
}

/**
 * Pictures of the note being written. It is not saved yet, so a picture is kept as files of its
 * own the moment it is added (it survives the app being killed) and shows from them; it goes to
 * the image pipeline once the note is queued (`store`), and its files go if the bar is discarded.
 */
export function useCaptureImages(parts: CaptureParts) {
  const staged = useMemo(() => createStaged<PendingImage>(), []);
  const files = useMemo(() => createStagedImages(openStagedBlobs()), []);
  const recover = useMemo(
    () =>
      createPickRecovery(takePendingPicks, {
        read: keptPick,
        picking: isPicking,
        forget: forgetPick,
      }),
    [],
  );
  const now = useRef(parts);
  now.current = parts;

  const show = (id: string, p: PendingImage) => {
    staged.add(id, p);
    stagePreview(id, stagedUri(id));
  };
  const drop = (id: string) => {
    dropPreview(id);
    void files.discard(id).catch(() => undefined);
  };
  /** `at` gives where the line goes and hears where the next one of its batch follows. */
  const intoBar = (id: string, record: PendingImage, at?: { spot: Spot | null }) => {
    show(id, record);
    // a lock that fell while it was being kept: its line goes in at the unlock
    whenOpen(() => {
      const { editor } = now.current;
      now.current.openBar();
      editor.insertImages([textLine(id)], at?.spot ?? null);
      if (at) at.spot = editor.focus && { id: editor.focus.id, offset: 0 };
      now.current.keep();
    });
  };

  /**
   * Hands pictures of the saved note `id` to the pipeline. Each staged file stays until the
   * pipeline has stored it: one that fails is tried again on the next start; one whose files are
   * gone loses its line. `append` puts the lines of the stored ones at the end of the note.
   */
  const store = async (id: string, { ids, files: records }: Claimed, append = false) => {
    if (!ids.length) return;
    // the note is saved by now: a failure here must not put its text back into the bar
    try {
      const pipeline = await running();
      const { added, gone, failed } = await files.handOver(records, id, (img) =>
        pipeline.addImage(img),
      );
      failed.forEach(() => toast(NOT_SAVED));
      [...added, ...gone].forEach(dropPreview);
      if (append && added.length) await editBody(id, (b) => addTextLines(b, added.map(textLine)));
      // a doc keeps the line of a lost picture
      const inDoc = records[0]?.parent.kind === 'doc';
      if (gone.length && !inDoc) await editBody(id, (body) => gone.reduce(removeImage, body));
    } catch (e) {
      toastSaveFailure(failKind(e));
    }
  };

  /** Each picture belongs to the capture it was picked in (see `stageBatch`); a sign-out drops them. */
  const stage = (picked: PickedImage[], at: Spot | null, owner = now.current.noteId()) =>
    whenOpen(
      () => {
        const live = sessionGuard();
        const where = { spot: at };
        void stageBatch(picked, owner, {
          live,
          current: () => now.current.noteId(),
          newId: randomUuid,
          prepare: async (src) => (await prepareImages([src]))[0] ?? null,
          read: readBytes,
          put: (pic, parent) => files.put(pic, parent),
          show: (id, record) => {
            markGrow(id, record);
            intoBar(id, record, where);
          },
          late: (from, id, record) =>
            void now.current
              .saved(from)
              .then((saved) =>
                saved ? store(from, { ids: [id], files: [record] }, true) : intoBar(id, record),
              ),
          drop,
          fail: () => toast(NOT_SAVED),
          done: deleteCacheFile,
        });
      },
      picked.map((p) => p.uri),
    );

  /** This bar, for pictures that come back to it late. */
  const asTarget = (): RecoveryBar => ({
    id: () => now.current.noteId(),
    saved: (id) => now.current.saved(id),
    stage: (x, at) => stage(x, now.current.editor.spotAt(at)),
  });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const gone = mountBar(asTarget());
    return () => {
      alive.current = false;
      gone();
    };
  }, []);

  const claim = (text: string): Claimed => {
    const { ids, files: mine, dropped } = staged.claim(text);
    [...dropped.keys()].forEach(drop);
    return { ids, files: mine };
  };

  return {
    stage,
    store,
    /** The pictures the saved text holds leave with it, named under its note; those it no longer holds are gone. */
    claim,
    adopt: (c: Claimed, id: string) => files.adopt(c.files, id),
    /** The text became the new doc `id`: its pictures follow once the doc is stored, an upload needs its parent. */
    toDoc: (c: Claimed, id: string) => {
      if (!c.ids.length) return;
      const named = files.adopt(c.files, id, 'doc').catch(() => null);
      onDocMade(id, () => {
        void named.then((mine) =>
          mine ? store(id, { ids: c.ids, files: mine }) : toast(NOT_SAVED),
        );
      });
    },
    /** The bar is emptied: its pictures' files go. */
    discardAll: () => void claim(''),
    restore: (c: Claimed) => staged.restore(c.ids, c.files),
    /**
     * After a start: pictures of a note or doc that was created are handed over, those of the restored
     * draft show again, the rest are deleted. Returns the draft's lines that lost their files.
     */
    async revive(body: string, noteExists: (id: string) => Promise<boolean>): Promise<string[]> {
      const wanted = new Set(findImageTokens(body).map((t) => t.id));
      const { restored, queue } = await files.settle(wanted, (id, kind) =>
        kind === 'doc' ? docStored(id) : noteExists(id),
      );
      restored.forEach((p) => show(p.id, p));
      for (const rec of queue) await store(rec.parent.id, { ids: [rec.id], files: [rec] });
      const kept = new Set([...restored, ...queue].map((p) => p.id));
      return lostLines(body, kept);
    },
    choose: async (source: ImageSource) => {
      const at = now.current.editor.spot();
      const owner = now.current.noteId();
      const to = { kind: 'capture' as const, id: owner, at: now.current.editor.anchorOf(at) };
      const live = sessionGuard();
      rememberPick(to);
      const picked = await (source === 'camera' ? takePhoto() : pickFromGallery());
      forgetPick();
      // a sign-out meanwhile: the picture belongs to nobody
      if (!live()) picked.forEach((p) => deleteCacheFile(p.uri));
      else if (alive.current) stage(picked, at, owner);
      else handToBar(picked, to);
    },
    paste: (rowId: number, image: PickedImage) => stage([image], now.current.editor.spot(rowId)),
    /** Pictures that came back to an activity Android killed meanwhile, to where they were picked for. */
    takePending: () =>
      void recover().then(({ got, to }) => {
        if (got.length) void routeRecovered(got, to, asTarget());
      }),
  };
}
