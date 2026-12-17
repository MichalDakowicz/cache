/** The note or doc whose images are shown, as its editor holds it. */
export interface ImageDoc {
  kind: 'note' | 'doc';
  /** The whole body, header and attachment lines included (joinImages). */
  read: () => string;
  /** Takes a changed whole body: split it, show it, save it. */
  write: (body: string) => void;
  /** For an editor that may be gone by the time of a change (an Undo): applies it anyway. */
  change?: (edit: (body: string) => string) => void;
  /** Puts focus back in the text when the image that had it is gone. */
  focusText?: () => void;
}

/** What a shown image can ask for; made by useImageOps. */
export interface ImageOps {
  /** Opens the viewer; `caption` puts the caret in its caption field. */
  open: (id: string, caption?: boolean) => void;
  menu: (id: string, x: number, y: number) => void;
  remove: (id: string) => void;
  /** Takes back the Undo of the last removal: its editor now holds something else. */
  retire: () => void;
  caption: (id: string, text: string) => void;
}
