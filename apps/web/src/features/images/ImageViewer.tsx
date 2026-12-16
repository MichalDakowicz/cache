import { createPortal } from 'react-dom';
import { ViewerDialog } from './ViewerDialog';
import type { Viewer } from './useViewer';
import type { ImageOps } from './types';

/** One image over the whole window; it grows out of its thumbnail and shrinks back into it. */
export function ImageViewer({ viewer, ops }: { viewer: Viewer; ops: ImageOps }) {
  if (!viewer.shown) return null;
  return createPortal(
    <ViewerDialog viewer={viewer} ops={ops} shown={viewer.shown} />,
    document.body,
  );
}
