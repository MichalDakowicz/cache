import { useEffect, useRef } from 'react';
import type { Spot } from '@cache/core';
import type { ImageSource } from '../images/AddImageSheet';
import { forgetPick, rememberPick } from '../images/pickDestination';
import { pickFromGallery, takePhoto } from '../images/pickImages';
import type { Anchor } from '../images/pickDestination';
import type { PickedImage } from '../images/types';
import { deleteCacheFile } from '../../native/cacheDir';
import { sessionGuard } from '../sync/syncInstance';
import { addToNote, setPickTarget } from './pickTarget';
import type { RowsEditor } from './useRowsEditor';

/**
 * Images added to the open note: from the gallery, the camera or the keyboard. They are stored
 * first, then their lines go in at the caret (or, once the note is closed, at the end of its text).
 */
export function useNotePicks(id: string, editor: RowsEditor) {
  const now = useRef(editor);
  now.current = editor;
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(
    () =>
      setPickTarget(id, {
        insert: (lines, at) => now.current.insertImages(lines, at),
        spotAt: (anchor) => now.current.spotAt(anchor),
      }),
    [id],
  );

  const add = (picked: PickedImage[], at: Spot | Anchor | null) => addToNote(picked, id, at);

  return {
    choose: async (source: ImageSource) => {
      // where the caret was before the picker took the screen, kept in case Android kills the app
      const at = now.current.spot();
      const anchor = now.current.anchorOf(at);
      const live = sessionGuard();
      rememberPick({ kind: 'note', id, at: anchor });
      const picked = await (source === 'camera' ? takePhoto() : pickFromGallery());
      forgetPick();
      // a sign-out meanwhile: the picture belongs to nobody
      if (!live()) return picked.forEach((p) => deleteCacheFile(p.uri));
      // a relaunched Activity mounted the note anew, with other row ids
      add(picked, alive.current ? at : anchor);
    },
    paste: (rowId: number, image: PickedImage) => add([image], now.current.spot(rowId)),
  };
}
