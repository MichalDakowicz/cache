import type { DocCodeEdge, LineInfo } from '@cache/core';
import type { Spot } from './docSpan';
import type { EditHandlers } from './DocRow';

export interface DocEditor {
  lines: string[];
  infos: LineInfo[];
  edges: DocCodeEdge[];
  /** The line being edited, or -1 while the doc is only being read. */
  active: number;
  /** The cell being edited when the active line is a table row, else -1. */
  cell: number;
  /** First line of the table selected for deletion, or -1. */
  selected: number;
  deselect: () => void;
  edit: EditHandlers;
  /** The doc element, for reading what the browser has selected in it. */
  prose: React.RefObject<HTMLDivElement>;
  /** A mouse press on a line; col is where in its raw text, null on the line being edited. */
  press: (row: number, col: number | null) => void;
  activate: (row: number, col: number) => void;
  toggle: (row: number) => void;
  /** The caret goes to the end of the last line. */
  focusEnd: () => void;
  /** The whole body, header and attachment lines included. */
  read: () => string;
  /** Takes a changed whole body as one undo step (an image moved, removed or captioned). */
  swap: (body: string) => void;
  /** Puts image token lines on their own lines at `at`, or at the end of the doc. */
  insert: (add: string[], at: Spot | null) => void;
  /** Where the caret is, or where a drop landed; null when nowhere in the text. */
  spot: (point?: { x: number; y: number }) => Spot | null;
  undo: (redo: boolean) => void;
  /** Puts text in without announcing a change (a resolved sync conflict). */
  replace: (body: string) => void;
}
