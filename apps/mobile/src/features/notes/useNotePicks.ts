import { useEffect, useRef } from 'react';
import type { Spot } from '@cache/core';
import type { ImageSource } from '../images/AddImageSheet';
import { forgetPick, rememberPick } from '../images/pickDestination';
import { pickFromGallery, takePhoto } from '../images/pickImages';
import type { Anchor } from '../images/pickDestination';
import type { PickedImage } from '../images/types';
import { deleteCacheFile } from '../../native/cacheDir';
import { sessionGuard } from '../sync/syncInstance';
import { addToNote, setPickTarget, type LateAt } from './pickTarget';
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

  const add = (picked: PickedImage[], at: LateAt) => addToNote(picked, id, at);

  /** `anchorOf` in the rows of the saved text, which lost the blank rows the editor starts with. */
  const savedAnchor = (at: Spot | null): Anchor | null => {
    const anchor = now.current.anchorOf(at);
    if (!anchor) return null;
    const lines = now.current.read().split('\n');
    // one blank row is one line; blank is what `splitNote` trims
    const first = lines.findIndex((line) => line.trim());
    const blank = first < 0 ? lines.length : first;
    return anchor.row < blank ? { row: 0, offset: 0 } : { ...anchor, row: anchor.row - blank };
  };

  /**
   * Read when the lines go in, after storing: by row id while this screen lives, else by row
   * position, since a note opened anew (or an Activity relaunched) has other row ids. The position
   * is counted then too, in the rows this screen left behind: typing meanwhile may have moved it.
   */
  const late = (at: Spot | null) => () => (alive.current ? at : savedAnchor(at));

  return {
    choose: async (source: ImageSource) => {
      // where the caret was before the picker took the screen, kept in case Android kills the app
      const at = now.current.spot();
      const live = sessionGuard();
      rememberPick({ kind: 'note', id, at: savedAnchor(at) });
      const picked = await (source === 'camera' ? takePhoto() : pickFromGallery());
      forgetPick();
      // a sign-out meanwhile: the picture belongs to nobody
      if (!live()) return picked.forEach((p) => deleteCacheFile(p.uri));
      add(picked, late(at));
    },
    paste: (rowId: number, image: PickedImage) => add([image], late(now.current.spot(rowId))),
  };
}
