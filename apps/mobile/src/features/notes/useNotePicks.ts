import { useEffect, useRef } from 'react';
import type { Spot } from '@cache/core';
import type { ImageSource } from '../images/AddImageSheet';
import { forgetPick, rememberPick } from '../images/pickDestination';
import { pickFromGallery, takePhoto } from '../images/pickImages';
import type { PickedImage } from '../images/types';
import { addToNote, setPickTarget } from './pickTarget';
import type { RowsEditor } from './useRowsEditor';

/**
 * Images added to the open note: from the gallery, the camera or the keyboard. They are stored
 * first, then their lines go in at the caret (or, once the note is closed, at the end of its text).
 */
export function useNotePicks(id: string, editor: RowsEditor) {
  const now = useRef(editor);
  now.current = editor;

  useEffect(
    () =>
      setPickTarget(id, {
        insert: (lines, at) => now.current.insertImages(lines, at),
        spotAt: (anchor) => now.current.spotAt(anchor),
      }),
    [id],
  );

  const add = (picked: PickedImage[], at: Spot | null) => addToNote(picked, id, at);

  return {
    choose: async (source: ImageSource) => {
      // where the caret was before the picker took the screen, kept in case Android kills the app
      const at = now.current.spot();
      rememberPick({ kind: 'note', id, at: now.current.anchorOf(at) });
      const picked = await (source === 'camera' ? takePhoto() : pickFromGallery());
      forgetPick();
      add(picked, at);
    },
    paste: (rowId: number, image: PickedImage) => add([image], now.current.spot(rowId)),
  };
}
