/** The note or doc whose images are shown, as its editor holds it. */
export interface ImageDoc {
  kind: 'note' | 'doc';
  /** The whole body, header and attachment lines included (joinImages). */
  read: () => string;
  /** Takes a changed whole body: split it, show it, save it. */
  write: (body: string) => void;
  /** Puts focus back in the text when the image that had it is gone. */
  focusText?: () => void;
}

/** What a shown image can ask for; made by useImageOps. */
export interface ImageOps {
  /** Opens the viewer; `caption` puts the caret in its caption field. */
  open: (id: string, caption?: boolean) => void;
  menu: (id: string, x: number, y: number) => void;
  remove: (id: string) => void;
  caption: (id: string, text: string) => void;
}
