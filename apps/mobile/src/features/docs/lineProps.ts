import type { DocCodeEdge, DocLineKind } from '@cache/core';
import type { PickedImage } from '../images/types';
import type { DocAsk, DocEditorApi } from './useDocEditor';

/** What one line needs to draw: flat values, so a line that did not change is not drawn again. */
export interface LineProps {
  row: number;
  text: string;
  kind: DocLineKind;
  level: number;
  marker: number;
  done: boolean;
  edge: DocCodeEdge;
  /** The line is editable code fence markup shown only while its block has the caret. */
  shown: boolean;
  /** An ordered item's number, as typed. */
  label: string;
  active: boolean;
  /** The caret request for this line while it is the active one. */
  ask: DocAsk | null;
  /** The editor's epoch the active line was drawn at (0 for the others). */
  epoch: number;
  /** The editor's activation the active line was drawn at (0 for the others). */
  act: number;
  editor: DocEditorApi;
  onLink: (title: string) => void;
  /** The keyboard (or the clipboard) sent a picture into this line. */
  onPasteImage: (row: number, image: PickedImage) => void;
}
