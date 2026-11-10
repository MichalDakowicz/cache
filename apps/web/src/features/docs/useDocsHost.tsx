import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Doc, NotesView } from '@cache/core';
import { emitAppEvent, useAppEvent } from '../../lib/appEvents';
import { closeOpen, openInList } from '../../lib/nav';
import { useOpenTarget } from '../../lib/useRoute';
import { openContextMenu, registerContextMenu } from '../../ui/menuStore';
import type { NoteFilter } from '../notes/noteFilters';
import { DocScreen } from './DocScreen';
import { onDocGone } from './docBus';
import { matchesDocFilter } from './docFilters';
import { docMenu } from './docMenu';
import { useDocActions } from './useDocActions';
import { useDocs } from './useDocs';

/**
 * Everything the notes screen needs for docs: the cards to show, the right-click menu, and
 * the editor that takes the page while a doc is open (a new doc, one picked in search, a card).
 */
export function useDocsHost(view: NotesView, filter: NoteFilter) {
  const data = useDocs(view === 'trash' ? 'trash' : 'docs');
  const actions = useDocActions(data);
  const [open, setOpen] = useState<{ id: string | null } | null>(null);
  const { reload } = data;

  /** Id a new doc was given on its first save; the editor keeps running, only the address moves. */
  const created = useRef<string | null>(null);
  useAppEvent('new-doc', () => {
    created.current = null;
    setOpen({ id: null });
  });
  /** The address moves to the doc, then the editor takes the page. */
  const openId = useCallback((id: string) => {
    created.current = null;
    openInList('doc', id);
    setOpen({ id });
  }, []);
  const onCreated = useCallback((id: string) => {
    created.current = id;
    openInList('doc', id);
  }, []);
  useAppEvent('open-doc', (e) => openId(e.id));

  const close = useCallback(() => {
    created.current = null;
    closeOpen('doc');
    setOpen(null);
    void reload();
  }, [reload]);
  const openDoc = useCallback((doc: Doc) => openId(doc.id), [openId]);

  // the address decides: Back, Forward or a reload open, swap or close the editor
  const target = useOpenTarget();
  const wanted = target?.kind === 'doc' ? target.id : null;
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
        setOpen(null);
      }),
    [],
  );
  useEffect(() => {
    if (wanted) {
      const same = (now: typeof open) => now?.id === wanted || (!now?.id && wanted === created.current);
      setOpen((now) => (same(now) ? now : { id: wanted }));
    } else if (noTarget && (showing.current?.id || created.current)) {
      created.current = null;
      setOpen(null);
      void reload();
    }
  }, [wanted, noTarget, reload]);

  const latest = useRef({ docs: data.docs, view, actions });
  useEffect(() => {
    latest.current = { docs: data.docs, view, actions };
  });
  const menuFor = useCallback(
    (doc: Doc) => docMenu(doc, latest.current.view, latest.current.actions, openDoc),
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

  const shown = useMemo(
    () => (view === 'archive' ? [] : data.docs.filter((d) => matchesDocFilter(d, filter))),
    [view, data.docs, filter],
  );

  const screen = open && (
    <DocScreen
      id={open.id}
      onClose={close}
      onOpenNote={(id) => emitAppEvent({ type: 'open-note', id })}
      onOpenDoc={openId}
      onCreated={onCreated}
    />
  );

  return {
    docs: shown,
    all: data.docs,
    open: !!open,
    screen,
    cardHandlers: { onOpen: openDoc, onMore },
  };
}
