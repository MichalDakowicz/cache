import type { bodyBlocks, Spot } from '@cache/core';

/** The rows of a note body and what the sheet, the capture bar and the images can do to them. */
export interface BodyEditor {
  rows: bodyBlocks.Row[];
  /** The element holding the rows, for reading what the browser has selected in them. */
  box: React.RefObject<HTMLDivElement>;
  /** A mouse press on a row's text, which may become a drag across rows. */
  press: (e: React.MouseEvent) => void;
  register: (id: number) => (el: HTMLElement | null) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>, id: number) => void;
  onInput: (e: React.FormEvent<HTMLElement>, id: number) => void;
  onPaste: (e: React.ClipboardEvent<HTMLElement>, id: number) => void;
  onCompositionStart: () => void;
  onCompositionEnd: (e: React.CompositionEvent<HTMLElement>, id: number) => void;
  toggle: (id: number) => void;
  focus: (at?: 'start' | 'end') => void;
  /** Markdown for what is written now. */
  read: () => string;
  /** Replaces everything with the given markdown, without announcing a change. */
  reset: (markdown: string) => void;
  checklist: () => void;
  addTag: () => void;
  /** Adds a `remind me ` line at the end for the time to be typed in plain words. */
  remind: () => void;
  /** Asks for the note picker at the caret; the pick goes in through insertLink. */
  linkHere: () => void;
  insertLink: (title: string) => void;
  caret: () => { row: number; offset: number } | null;
  place: (row: number, offset: number) => void;
  /** Replaces everything with a changed body and announces it; unchanged rows stay mounted. */
  write: (markdown: string) => void;
  /** Image token lines on rows of their own at `at`, or at the end. */
  insertImages: (lines: string[], at: Spot | null) => void;
  /** Where the caret is, or what is under a point of the screen. */
  spot: (point?: { x: number; y: number }) => Spot | null;
  /** The caret or focus goes to the row above or below. */
  step: (id: number, by: -1 | 1) => void;
  /** Rows of images just added, which grow into their place. */
  fresh: Set<number>;
}
