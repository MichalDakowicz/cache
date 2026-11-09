import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Doc, NotesView } from '@cache/core';
import { emitAppEvent, useAppEvent } from '../../lib/appEvents';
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

  useAppEvent('new-doc', () => setOpen({ id: null }));
  useAppEvent('open-doc', (e) => setOpen({ id: e.id }));
  useEffect(() => onDocGone((id) => setOpen((now) => (now?.id === id ? null : now))), []);

  const close = useCallback(() => {
    setOpen(null);
    void reload();
  }, [reload]);
  const openDoc = useCallback((doc: Doc) => setOpen({ id: doc.id }), []);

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
      onOpenDoc={(id) => setOpen({ id })}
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
