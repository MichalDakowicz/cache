import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Doc, type NoteFilter, isRefused } from '@cache/core';
import { emitAppEvent, useAppEvent } from '../../lib/appEvents';
import { closeOpen, openInList } from '../../lib/nav';
import { useOpenTarget } from '../../lib/useRoute';
import { openContextMenu, registerContextMenu } from '../../ui/menuStore';
import type { Box } from '../notes/sheetMotion';
import type { Section } from '@cache/core';
import { DocScreen } from './DocScreen';
import { onDocGone } from './docBus';
import { matchesDocFilter } from './docFilters';
import { docMenu } from './docMenu';
import type { Placed } from '../../lib/workspaceView';
import { useRefusedRows } from '../sync/useRefusedRows';
import { takeOrigin, watchOrigins } from './openOrigin';
import { useDocActions } from './useDocActions';
import { useDocs } from './useDocs';

/**
 * Everything the notes screen needs for docs: the cards to show, the right-click menu, and
 * the editor that takes the page while a doc is open (a new doc, one picked in search, a card).
 * The docs of the open Trash section load only while it is open; Archive holds no docs.
 */
/** `keep` narrows the docs to the workspace in view; the menus still know every doc. */
export function useDocsHost(
  filter: NoteFilter,
  section: Section | null,
  keep: <T extends Placed>(items: T[]) => T[],
) {
  const data = useDocs('docs');
  const side = useDocs('trash', section === 'trash');
  const actions = useDocActions();
  // `from` is the card or row the page grows from; `closing` is the page shrinking back
  const [open, setOpen] = useState<{ id: string | null; from: Box | null } | null>(null);
  const [closing, setClosing] = useState(false);
  useEffect(watchOrigins, []);

  /** Id a new doc was given on its first save; the editor keeps running, only the address moves. */
  const created = useRef<string | null>(null);
  useAppEvent('new-doc', () => {
    created.current = null;
    setClosing(false);
    setOpen({ id: null, from: takeOrigin() });
  });
  /** The address moves to the doc, then the editor takes the page. */
  const openId = useCallback((id: string) => {
    created.current = null;
    openInList('doc', id);
    setClosing(false);
    setOpen({ id, from: takeOrigin() });
  }, []);
  const onCreated = useCallback((id: string) => {
    created.current = id;
    openInList('doc', id);
  }, []);
  useAppEvent('open-doc', (e) => openId(e.id));

  const wantedNow = useRef<string | null>(null);
  /** The page shrinks back first; `finish` then takes it off. */
  const startClose = useCallback(() => setClosing(true), []);
  const close = useCallback(() => {
    created.current = null;
    closeOpen('doc');
    startClose();
  }, [startClose]);
  const finish = useCallback(() => {
    setClosing(false);
    // forwarded to the same doc while it was shrinking: it comes back
    setOpen(wantedNow.current ? { id: wantedNow.current, from: null } : null);
  }, []);
  const openDoc = useCallback((doc: Doc) => openId(doc.id), [openId]);

  // the address decides: Back, Forward or a reload open, swap or close the editor
  const target = useOpenTarget();
  const wanted = target?.kind === 'doc' ? target.id : null;
  wantedNow.current = wanted;
  const noTarget = !target;
  const showing = useRef(open);
  useEffect(() => {
    showing.current = open;
  });
  useEffect(
    () =>
      onDocGone((id) => {
        if ((showing.current?.id ?? created.current) !== id) return;
        closeOpen('doc');
        setClosing(false);
        setOpen(null);
      }),
    [],
  );
  useEffect(() => {
    if (wanted) {
      const same = (now: typeof open) =>
        now?.id === wanted || (!now?.id && wanted === created.current);
      if (!same(showing.current)) setClosing(false);
      setOpen((now) => (same(now) ? now : { id: wanted, from: null }));
    } else if (noTarget && (showing.current?.id || created.current)) {
      created.current = null;
      startClose();
    }
  }, [wanted, noTarget, startClose]);

  const refused = useRefusedRows();
  const latest = useRef({ docs: [...data.docs, ...side.docs], actions, refused });
  useEffect(() => {
    latest.current = { docs: [...data.docs, ...side.docs], actions, refused };
  });
  const menuFor = useCallback(
    (doc: Doc) =>
      docMenu(
        doc,
        doc.trashedAt ? 'trash' : 'notes',
        latest.current.actions,
        openDoc,
        isRefused(latest.current.refused, 'docs', doc.id),
      ),
    [openDoc],
  );
  useEffect(
    () =>
      registerContextMenu('doc', (el) => {
        const doc = latest.current.docs.find((d) => d.id === el.dataset.docId);
        return doc ? menuFor(doc) : [];
      }),
    [menuFor],
  );
  const onMore = useCallback(
    (doc: Doc, button: HTMLElement) => {
      const r = button.getBoundingClientRect();
      openContextMenu(menuFor(doc), r.left, r.bottom + 4);
    },
    [menuFor],
  );

  const here = useMemo(() => keep(data.docs), [keep, data.docs]);
  const shown = useMemo(() => here.filter((d) => matchesDocFilter(d, filter)), [here, filter]);

  const screen = open && (
    <DocScreen
      id={open.id}
      from={open.from}
      closing={closing}
      onDone={finish}
      onClose={close}
      onOpenNote={(id) => emitAppEvent({ type: 'open-note', id })}
      onOpenDoc={openId}
      onCreated={onCreated}
    />
  );

  return {
    docs: shown,
    all: here,
    loaded: data.loaded,
    sideDocs: section === 'trash' ? side.docs : [],
    sideLoaded: side.loaded,
    open: !!open,
    closing,
    screen,
    cardHandlers: { onOpen: openDoc, onMore },
  };
}
