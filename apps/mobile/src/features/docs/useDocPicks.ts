import { useCallback, useEffect, useRef } from 'react';
import type { ImageSource } from '../images/AddImageSheet';
import { forgetPick, rememberPick } from '../images/pickDestination';
import { pickFromGallery, takePhoto } from '../images/pickImages';
import type { PickedImage } from '../images/types';
import { deleteCacheFile } from '../../native/cacheDir';
import { docBridgeFor } from '../notes/noteNav';
import { sessionGuard } from '../sync/syncInstance';
import { addToDoc, type DocAt } from './docPicks';
import { followRow, type Mark } from './followLine';
import type { DocEditorApi } from './useDocEditor';

/**
 * Images added to the open doc `id`: from the gallery, the camera or the keyboard. They are stored
 * first, then their lines go in after the caret's line (found by its id when they arrive), or at the
 * end of the text. A doc not saved yet (`id` null) has nothing to hang a picture on: a pasted one is
 * dropped from the cache, since a doc is only stored once text is typed.
 */
export function useDocPicks(id: string | null, editor: DocEditorApi) {
  const now = useRef({ id, editor });
  now.current = { id, editor };
  const mark = useRef<Mark | null>(null);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const follow = (m: Mark | null): DocAt =>
    m &&
    (() => {
      const { id: doc, editor: ed } = now.current;
      return followRow(m, ed.ids, !alive.current, doc !== null && docBridgeFor(doc) !== null);
    });

  return {
    /** Taken when ⋯ is tapped, before its sheet blurs the input and the caret line is lost. */
    mark: useCallback(() => {
      const row = now.current.editor.active?.row;
      mark.current = row === undefined ? null : { row, line: now.current.editor.ids[row] };
    }, []),
    choose: useCallback(async (source: ImageSource) => {
      const doc = now.current.id;
      if (!doc) return;
      const m = mark.current;
      const live = sessionGuard();
      // the plain row is only for a kill: the lines are not known by id after a restart
      rememberPick({ kind: 'doc', id: doc, at: m && { row: m.row, offset: 0 } });
      const picked = await (source === 'camera' ? takePhoto() : pickFromGallery());
      forgetPick();
      // a sign-out meanwhile: the picture belongs to nobody
      if (!live()) return picked.forEach((p) => deleteCacheFile(p.uri));
      // a relaunched Activity mounted the doc anew, with other line ids: the row still fits
      addToDoc(picked, doc, alive.current ? follow(m) : (m?.row ?? null));
    }, []),
    paste: useCallback((row: number, image: PickedImage) => {
      const { id: doc, editor: ed } = now.current;
      if (doc) addToDoc([image], doc, follow({ row, line: ed.ids[row] }));
      else deleteCacheFile(image.uri);
    }, []),
  };
}
