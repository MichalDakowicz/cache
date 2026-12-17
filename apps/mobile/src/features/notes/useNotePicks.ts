import { useEffect, useRef } from 'react';
import type { Spot } from '@cache/core';
import type { ImageSource } from '../images/AddImageSheet';
import { addPicked } from '../images/addPicked';
import { pickFromGallery, takePhoto } from '../images/pickImages';
import type { PickedImage } from '../images/types';
import { editBody } from './editBody';
import { addTextLines, textLine } from './noteFrame';
import { setPickTarget } from './pickTarget';
import { failKind, toastSaveFailure } from './saveToast';
import type { RowsEditor } from './useRowsEditor';

/**
 * Images added to the open note: from the gallery, the camera or the keyboard. They are stored
 * first, then their lines go in at the caret (or, once the note is closed, at the end of its text).
 */
export function useNotePicks(id: string, editor: RowsEditor) {
  const live = useRef(true);
  const now = useRef(editor);
  now.current = editor;

  const add = (picked: PickedImage[], at: Spot | null) =>
    addPicked(picked, { kind: 'note', id }, (ids) => {
      const lines = ids.map(textLine);
      if (!lines.length) return;
      if (live.current) now.current.insertImages(lines, at);
      else
        void editBody(id, (body) => addTextLines(body, lines)).catch((e: unknown) =>
          toastSaveFailure(failKind(e)),
        );
    });

  useEffect(() => {
    live.current = true;
    const stop = setPickTarget((picked) => add(picked, null));
    return () => {
      live.current = false;
      stop();
    };
  }, [id]);

  return {
    choose: async (source: ImageSource) => {
      // where the caret was before the picker took the screen
      const at = now.current.spot();
      add(await (source === 'camera' ? takePhoto() : pickFromGallery()), at);
    },
    paste: (rowId: number, image: PickedImage) => add([image], now.current.spot(rowId)),
  };
}
