import { useCallback, useRef } from 'react';
import type { ImageSource } from '../images/AddImageSheet';
import { forgetPick, rememberPick } from '../images/pickDestination';
import { pickFromGallery, takePhoto } from '../images/pickImages';
import type { PickedImage } from '../images/types';
import { deleteCacheFile } from '../../native/cacheDir';
import { addToDoc } from './docPicks';
import type { DocEditorApi } from './useDocEditor';

/**
 * Images added to the open doc `id`: from the gallery, the camera or the keyboard. They are stored
 * first, then their lines go in after the caret's line, or at the end of the text. A doc not saved
 * yet (`id` null) has nothing to hang a picture on: a pasted one is dropped from the cache.
 */
export function useDocPicks(id: string | null, editor: DocEditorApi) {
  const now = useRef({ id, editor });
  now.current = { id, editor };
  // opening a sheet blurs the input and clears `active`: the line is the last one that had the caret
  const line = useRef<number | null>(null);
  if (editor.active) line.current = editor.active.row;

  const choose = useCallback(async (source: ImageSource) => {
    const { id: doc } = now.current;
    if (!doc) return;
    // the caret's line before the sheets took the screen, kept in case Android kills the app
    const row = line.current;
    rememberPick({ kind: 'doc', id: doc, at: row === null ? null : { row, offset: 0 } });
    const picked = await (source === 'camera' ? takePhoto() : pickFromGallery());
    forgetPick();
    addToDoc(picked, doc, row);
  }, []);

  const paste = useCallback((row: number, image: PickedImage) => {
    const { id: doc } = now.current;
    if (doc) addToDoc([image], doc, row);
    else deleteCacheFile(image.uri);
  }, []);

  return { choose, paste };
}
