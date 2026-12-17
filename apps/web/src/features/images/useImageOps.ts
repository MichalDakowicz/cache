import { useCallback, useMemo, useRef, useState } from 'react';
import {
  findImageTokens,
  keepNoteTitle,
  moveToTextTop,
  removeImage,
  restoreImage,
  setImageCaption,
  setImagePlace,
  type ImagePlace,
} from '@cache/core';
import { dismissToast, toast } from '../../lib/toast';
import { openContextMenu } from '../../ui/menuStore';
import { useSyncStatus } from '../sync/useSyncStatus';
import { imageMenu } from './imageMenu';
import { saveOriginal } from './saveOriginal';
import { usePipeline } from './usePipeline';
import { useViewer, type Viewer } from './useViewer';
import { fadeIn } from './viewerFlip';
import type { ImageDoc, ImageOps } from './types';

const figureOf = (id: string) => document.querySelector<HTMLElement>(`[data-image-id="${id}"]`);

/** What the images of one note or doc can do; render `viewer` with <ImageViewer/>. */
export function useImageOps(doc: ImageDoc): { ops: ImageOps; viewer: Viewer } {
  const host = useRef(doc);
  host.current = doc;
  const pipeline = usePipeline();
  const offline = useSyncStatus().status.offline;
  const latest = useRef({ pipeline, offline });
  latest.current = { pipeline, offline };
  // the body is read at each use; this only redraws the viewer after a change
  const [, setTurn] = useState(0);
  const change = useCallback((edit: (body: string) => string) => {
    const doc = host.current;
    // a note's title never depends on where its images are (a doc's h1 is not a line to guard)
    const kept = doc.kind === 'note' ? (body: string) => keepNoteTitle(body, edit(body)) : edit;
    if (doc.change) doc.change(kept);
    else doc.write(kept(doc.read()));
    setTurn((n) => n + 1);
  }, []);
  const removal = useRef<() => void>();
  const viewer = useViewer(host, pipeline);
  const { open, close } = viewer;

  const ops = useMemo<ImageOps>(() => {
    const read = () => host.current.read();
    const tokenOf = (id: string) => findImageTokens(read()).find((t) => t.id === id);
    const remove = (id: string) => {
      const token = tokenOf(id);
      if (!token) return;
      close(true);
      change((body) => removeImage(body, id));
      const undo = () => change((body) => restoreImage(body, token));
      removal.current = undo;
      toast('Image removed', { undo });
    };
    const place = (id: string, to: ImagePlace) => {
      close(true);
      const { kind } = host.current;
      change((body) =>
        to === 'text' ? moveToTextTop(body, id, kind) : setImagePlace(body, id, to),
      );
      requestAnimationFrame(() => {
        const moved = figureOf(id);
        if (moved) fadeIn(moved);
      });
    };
    const caption = (id: string) => {
      const field = figureOf(id)?.querySelector<HTMLElement>('figcaption');
      if (!field) return open(id, true);
      field.focus();
      getSelection()?.selectAllChildren(field);
    };
    return {
      open,
      remove,
      retire: () => {
        if (removal.current) dismissToast(removal.current);
      },
      caption: (id, text) => change((body) => setImageCaption(body, id, text)),
      menu: (id, x, y) => {
        const token = tokenOf(id);
        if (!token) return;
        const items = imageMenu(token.place, latest.current.offline, {
          place: (to) => place(id, to),
          caption: () => caption(id),
          save: () => {
            const p = latest.current.pipeline;
            if (p) void saveOriginal(p, id).catch(() => undefined);
          },
          remove: () => remove(id),
        });
        openContextMenu(items, x, y);
      },
    };
  }, [open, close, change]);

  return { ops, viewer };
}
