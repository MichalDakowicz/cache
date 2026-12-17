import type { ImageStatus } from '@cache/core';

/**
 * What a shown image can ask for. The note editor (T2) and the viewer (T3) make one and hand it to
 * every ImagePic; nothing here knows about sheets or screens.
 */
export interface ImageOps {
  /** Opens the viewer; `caption` puts the caret in its caption field. */
  open: (id: string, caption?: boolean) => void;
  /** The ⋯ sheet of this image. */
  menu: (id: string) => void;
  /** Sets the caption written after the image's token. */
  caption: (id: string, text: string) => void;
  /** Takes the image out of the note (with its Undo). */
  remove: (id: string) => void;
}

/** The picture with its upload or download state, as drawn in a note, a header or a card. */
export interface ImagePicProps {
  id: string;
  /** Read out for the picture; "Image" when empty. */
  caption: string;
  ops: ImageOps;
  /** False on attachments: they open the viewer and have their menu there. Default true. */
  more?: boolean;
  /** Width over height, fixed; omitted, the picture's own shape once it loads (1.6 until then). */
  ratio?: number | undefined;
}

/** The state layer over (or in place of) a picture; ImagePic builds it from useImageState. */
export interface ImageStateProps {
  status: ImageStatus | null;
  offline: boolean;
  /** Not uploaded for two seconds or more, and not because an upload is merely slow. */
  waiting: boolean;
  /** A display copy is on this device. */
  here: boolean;
  onRetry: () => void;
}

/** A picture picked, taken or pasted, before it is compressed and stored. */
export interface PickedImage {
  /** file:// copy in the app cache; deleted once the image is stored or refused. */
  uri: string;
  mimeType: string;
  size: number;
  /** The name it came with. */
  name: string | null;
  width?: number | undefined;
  height?: number | undefined;
}
