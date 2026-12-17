import { useMemo, useRef, useState, type ReactElement } from 'react';
import { findImageTokens, viewerList, type ImagePlace } from '@cache/core';
import { dismissToast, toast } from '../../ui/Toast';
import { editBody } from '../notes/editBody';
import { bridgeFor } from '../notes/noteNav';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { useSyncStatus } from '../sync/useSyncStatus';
import { savePicture } from '../../native/savePicture';
import { ImageSheet } from './ImageSheet';
import { ImageViewer, type ViewerShown } from './ImageViewer';
import { imageEdits } from './imageEdits';
import { hasPreview } from './previews';
import { saveAndSay } from './saveOriginal';
import type { ImageOps } from './types';
import { usePipeline } from './usePipeline';

/** The text whose image lines are edited: a saved note or doc, or the capture bar's unsaved one. */
export interface ImageHost {
  kind: 'note' | 'doc';
  /** The text as it is now, typed but unsaved included. */
  read: () => string;
  write: (change: (body: string) => string) => Promise<void>;
  /** Its originals are not on the server yet (the capture bar): Save original waits for the save. */
  saveOff?: boolean;
}

/** An open note: its editor's text, and changes that land on the saved note even after it closes. */
export const noteHost = (note: { id: string; body: string }): ImageHost => ({
  kind: 'note',
  read: () => bridgeFor(note.id)?.read() ?? note.body,
  write: (change) => editBody(note.id, change),
});

interface Asked {
  id: string;
  captioning: boolean;
  turn: number;
}

/**
 * What the images of one open note or doc can do: the viewer (boards 43) and the ⋯ sheet (board 42).
 * Mount `layer` once in its screen and hand `ops` to its pictures.
 */
export function useImageOps(host: ImageHost): {
  ops: ImageOps;
  layer: ReactElement;
  /** The text is over (the capture bar saved or emptied): an Undo still offered for it goes. */
  retire: () => void;
} {
  const pipeline = usePipeline();
  const offline = useSyncStatus().status.offline;
  const [asked, setAsked] = useState<Asked | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // the body is read when it is needed; this only redraws the viewer after a change
  const [, redraw] = useState(0);
  const latest = useRef({ host, pipeline, offline });
  latest.current = { host, pipeline, offline };

  const edits = useMemo(
    () =>
      imageEdits({
        kind: host.kind,
        read: () => latest.current.host.read(),
        write: (change) => latest.current.host.write(change).finally(() => redraw((n) => n + 1)),
        say: (text, { undo }) => toast(text, { undo }),
        unsay: dismissToast,
        fail: (e) => toastSaveFailure(failKind(e)),
      }),
    [],
  );
  const body = host.read();
  const list = useMemo(
    // a picture still waiting in the capture bar shows from its own file
    () =>
      asked
        ? viewerList(body, (id) => pipeline?.imageStatus(id) !== 'missing' || hasPreview(id))
        : [],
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
        offline={offline || host.saveOff === true}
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
          void saveAndSay(p, id, latest.current.offline, savePicture, toast);
        })}
        onRemove={withMenu(ops.remove)}
      />
    </>
  );
  return { ops, layer, retire: edits.retire };
}
