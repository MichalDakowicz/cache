import { useMemo, useRef, useState, type ReactElement } from 'react';
import { findImageTokens, viewerList, type ImagePlace } from '@cache/core';
import { toast } from '../../ui/Toast';
import { editBody } from '../notes/editBody';
import { bridgeFor } from '../notes/noteNav';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { useSyncStatus } from '../sync/useSyncStatus';
import { savePicture } from '../../native/savePicture';
import { ImageSheet } from './ImageSheet';
import { ImageViewer, type ViewerShown } from './ImageViewer';
import { imageEdits } from './imageEdits';
import { saveOriginal } from './saveOriginal';
import type { ImageOps } from './types';
import { usePipeline } from './usePipeline';

interface Asked {
  id: string;
  captioning: boolean;
  turn: number;
}

/**
 * What the images of one open note can do: the viewer (boards 43) and the ⋯ sheet (board 42).
 * Mount `layer` once in the note screen and hand `ops` to its pictures.
 */
export function useImageOps(note: { id: string; body: string }): {
  ops: ImageOps;
  layer: ReactElement;
} {
  const pipeline = usePipeline();
  const offline = useSyncStatus().status.offline;
  const [asked, setAsked] = useState<Asked | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // the body is read when it is needed; this only redraws the viewer after a change
  const [, redraw] = useState(0);
  const latest = useRef({ note, pipeline, offline });
  latest.current = { note, pipeline, offline };

  const edits = useMemo(
    () =>
      imageEdits({
        // the editor's own text when the note is open: it may hold what is not saved yet
        read: () => bridgeFor(latest.current.note.id)?.read() ?? latest.current.note.body,
        write: (change) =>
          editBody(latest.current.note.id, change).finally(() => redraw((n) => n + 1)),
        say: (text, { undo }) => toast(text, { undo }),
        fail: (e) => toastSaveFailure(failKind(e)),
      }),
    [],
  );
  const body = bridgeFor(note.id)?.read() ?? note.body;
  const list = useMemo(
    () => (asked ? viewerList(body, (id) => pipeline?.imageStatus(id) !== 'missing') : []),
    [asked, body, pipeline],
  );
  const at = asked ? list.findIndex((t) => t.id === asked.id) : -1;
  const shown = useMemo<ViewerShown | null>(
    () =>
      asked && at >= 0 ? { list, at, captioning: asked.captioning, captionTurn: asked.turn } : null,
    [asked, list, at],
  );
  const place: ImagePlace | null =
    findImageTokens(body).find((t) => t.id === menuId)?.place ?? null;

  const ops = useMemo<ImageOps>(
    () => ({
      open: (id, captioning = false) =>
        setAsked((a) => ({ id, captioning, turn: (a?.turn ?? 0) + 1 })),
      menu: (id) => {
        setMenuId(id);
        setMenuOpen(true);
      },
      caption: (id, text) => void edits.caption(id, text),
      remove: (id) => {
        if (edits.remove(id)) setAsked(null);
      },
    }),
    [edits],
  );

  const closeMenu = () => setMenuOpen(false);
  const withMenu = (act: (id: string) => void) => () => {
    closeMenu();
    if (menuId) act(menuId);
  };

  const layer = (
    <>
      <ImageViewer
        shown={shown}
        onStep={(by) => {
          const next = list[at + by];
          if (next) setAsked((a) => ({ id: next.id, captioning: false, turn: a?.turn ?? 0 }));
        }}
        onMenu={ops.menu}
        onCaption={ops.caption}
        onClose={() => setAsked(null)}
      />
      <ImageSheet
        visible={menuOpen}
        place={place}
        offline={offline}
        onClose={closeMenu}
        onPlace={(to) => {
          withMenu((id) => {
            setAsked(null);
            void edits.place(id, to);
          })();
        }}
        onCaption={withMenu((id) => ops.open(id, true))}
        onSave={withMenu((id) => {
          const p = latest.current.pipeline;
          if (p)
            void saveOriginal(p, id, latest.current.offline, savePicture).catch(() => undefined);
        })}
        onRemove={withMenu(ops.remove)}
      />
    </>
  );
  return { ops, layer };
}
