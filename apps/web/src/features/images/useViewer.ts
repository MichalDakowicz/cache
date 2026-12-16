import { useCallback, useState, type MutableRefObject } from 'react';
import type { FoundImage, ImagePipeline } from '@cache/core';
import { previewUrl } from './previews';
import { viewerList } from './viewerList';
import type { ImageDoc } from './types';

export interface ViewerShown {
  list: FoundImage[];
  at: number;
  /** Open with the caret in the caption field. */
  caption: boolean;
}

export interface Viewer {
  shown: ViewerShown | null;
  /** True while the close motion runs. */
  closing: boolean;
  open: (id: string, caption?: boolean) => void;
  step: (by: -1 | 1) => void;
  /** `instant` skips the motion: the image moved or is gone. */
  close: (instant?: boolean) => void;
  /** Takes the viewer down and gives focus back; ImageViewer calls it when its motion ends. */
  done: () => void;
}

export function useViewer(doc: MutableRefObject<ImageDoc>, pipeline: ImagePipeline | null): Viewer {
  const [state, setState] = useState<{ id: string; caption: boolean; closing: boolean } | null>(
    null,
  );
  const list = state
    ? viewerList(
        doc.current.read(),
        (id) => !!previewUrl(id) || pipeline?.imageStatus(id) !== 'missing',
      )
    : [];
  const at = list.findIndex((t) => t.id === state?.id);

  const open = useCallback(
    (id: string, caption = false) => setState({ id, caption, closing: false }),
    [],
  );
  const done = useCallback(() => {
    setState((s) => {
      if (s) {
        // after the body change has been drawn
        requestAnimationFrame(() => {
          const figure = document.querySelector<HTMLElement>(`[data-image-id="${s.id}"]`);
          if (figure) figure.focus({ preventScroll: true });
          else doc.current.focusText?.();
        });
      }
      return null;
    });
  }, [doc]);
  const close = useCallback(
    (instant = false) => {
      if (instant) done();
      else setState((s) => s && { ...s, closing: true });
    },
    [done],
  );
  const step = (by: -1 | 1) => {
    const next = list[at + by];
    if (next) open(next.id);
  };

  return {
    shown: state && at >= 0 ? { list, at, caption: state.caption } : null,
    closing: state?.closing ?? false,
    open,
    step,
    close,
    done,
  };
}
