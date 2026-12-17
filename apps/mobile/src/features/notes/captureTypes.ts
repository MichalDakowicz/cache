import type { ReactElement } from 'react';
import type { ImageOps } from '../images/types';
import type { useCaptureImages } from './useCaptureImages';
import type { RowsEditor } from './useRowsEditor';

/** The capture bar: what it shows and what can be done to it. */
export interface Capture {
  open: boolean;
  title: string;
  pinned: boolean;
  /** The title field takes the caret on opening, unless it opened by the checklist button or from a draft. */
  focusTitle: boolean;
  editor: RowsEditor;
  /** Adding a picture: the gallery or camera, or one pasted by the keyboard. */
  images: Pick<ReturnType<typeof useCaptureImages>, 'choose' | 'paste'> & {
    ops: ImageOps;
    /** The viewer and the ⋯ sheet of its pictures; drawn once, wherever the bar is. */
    layer: ReactElement;
  };
  setTitle: (value: string) => void;
  openBar: () => void;
  togglePin: () => void;
  /** Opens with a first checklist item, or turns what is written into one. */
  makeChecklist: () => void;
  /** Saves what was typed (if anything) and closes; `announce` shows the toast. */
  finish: (announce: boolean) => void;
  /** Makes what was typed the start of a new doc and clears the bar; no note is saved. */
  startDoc: () => void;
}
