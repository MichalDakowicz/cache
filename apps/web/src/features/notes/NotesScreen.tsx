import { useCallback, useMemo, useRef, useState } from 'react';
import { updateNote } from '@cache/core';
import type { Note } from '@cache/core';
import { useDocsHost } from '../docs/useDocsHost';
import { showTrashedLogins } from '../vault/trashedLogins';
import { useTrashedLogins } from '../vault/useTrashedLogins';
import { Capture } from './Capture';
import { Filters } from './Filters';
import { NoteGrid } from './NoteGrid';
import { NoteSheet } from './NoteSheet';
import { ViewLinks } from './ViewLinks';
import { filterNotes, NO_FILTER, splitPinned, tagsInUse, type NoteFilter } from './noteFilters';
import { readResume } from './resume';
import { viewOfNote } from './sectionRules';
import { reminderChange } from './reminderChange';
import { failKind, toastSaveFailure } from './saveToast';
import { useCapture } from './useCapture';
import { useLayout } from './useLayout';
import { useClosingActions } from './useClosingActions';
import { useNoteActions } from './useNoteActions';
import { useNoteMenus } from './useNoteMenus';
import { useRestoreOnce } from './useRestoreOnce';
import { useNoteSheet } from './useNoteSheet';
import { useNoteLists } from './useNoteLists';
import { useSection } from './useSection';

export function NotesScreen() {
  const { section, shown: shownSection, toggle } = useSection();
  const [filter, setFilter] = useState<NoteFilter>(NO_FILTER);
  const [layout, setLayout] = useLayout();
  const lists = useNoteLists(section, shownSection);
  const { all: data, main, side } = lists;
  const docs = useDocsHost(filter, section);
  const trashed = useTrashedLogins(section === 'trash');
  const plainActions = useNoteActions(data);
  const { reload, patchLocal } = data;

  const capture = useCapture(reload);
  const { sheet, live, open, close, done, openNote, openTitle, remind, wanted } = useNoteSheet(
    data.notes,
    data.loaded,
    main.notes,
  );
  const actions = useClosingActions(plainActions, sheet?.opened.id, close);
  const openMore = useNoteMenus({ notes: data.notes, actions, open, remind });

  const notesRef = useRef(data.notes);
  notesRef.current = data.notes;
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  // the text the server still has for a note whose save failed: the local copy already moved on
  const unsavedFrom = useRef(new Map<string, string>());
  const saveBody = useCallback(
    (id: string, body: string): Promise<void> => {
      const before =
        unsavedFrom.current.get(id) ?? notesRef.current.find((n) => n.id === id)?.body ?? '';
      const remindAt = reminderChange(before, body);
      patchLocal(id, { body, ...(remindAt !== undefined ? { remindAt } : {}) });
      // one at a time, in order: each update is several requests, so an older body could land last
      const done = saves.current.then(async () => {
        try {
          await updateNote(id, { body, ...(remindAt !== undefined ? { remindAt } : {}) });
        } catch (error) {
          if (!unsavedFrom.current.has(id)) unsavedFrom.current.set(id, before);
          throw error;
        }
        unsavedFrom.current.delete(id);
        void reload();
      });
      saves.current = done.catch(() => undefined);
      return done;
    },
    [patchLocal, reload],
  );

  const restored = useRef(readResume());
  useRestoreOnce(restored, 'notes', main, open, !!wanted);

  const tags = useMemo(() => tagsInUse([...main.notes, ...docs.all]), [main.notes, docs.all]);
  const shown = useMemo(() => filterNotes(main.notes, filter), [main.notes, filter]);
  const { pinned, rest } = useMemo(() => splitPinned(shown), [shown]);
  const handlers = {
    layout,
    inTrash: false,
    onOpen: open,
    onPin: actions.pin,
    onMore: openMore,
    onBody: (note: Note, body: string) =>
      saveBody(note.id, body).catch((e: unknown) => toastSaveFailure(failKind(e))),
    onLink: openTitle,
  };
  const docGrid = { docs: docs.docs, docHandlers: docs.cardHandlers };
  const filtered = filter.kind !== 'all' || filter.tag !== null;
  // the sections show everything: a filter only narrows the notes above them
  const loginGrid = showTrashedLogins(section ?? 'notes', trashed.open, false)
    ? { logins: trashed.logins, onLoginMore: trashed.onMore }
    : {};
  const sideReady = side.loaded && (shownSection === 'archive' || docs.sideLoaded);
  const sideEmpty =
    sideReady &&
    side.notes.length === 0 &&
    docs.sideDocs.length === 0 &&
    (loginGrid.logins?.length ?? 0) === 0;
  const empty = filtered && shown.length === 0 && docs.docs.length === 0;
  const hasRest = rest.length > 0 || docs.docs.length > 0;

  return (
    <div className="notes">
      {docs.open ? (
        docs.screen
      ) : (
        <div className="page">
          <Capture capture={capture} />
          <Filters
            filter={filter}
            tags={tags}
            layout={layout}
            onFilter={setFilter}
            onLayout={setLayout}
          />
          {pinned.length > 0 ? (
            <>
              <p className="label section-label">Pinned</p>
              <NoteGrid notes={pinned} {...handlers} />
              {hasRest && <p className="label section-label">Everything else</p>}
              <NoteGrid notes={rest} {...docGrid} {...handlers} />
            </>
          ) : (
            <>
              <NoteGrid notes={shown} {...docGrid} {...handlers} />
              {empty && <p className="hint">Nothing here.</p>}
            </>
          )}
          <ViewLinks section={section} onToggle={toggle} ready={sideReady}>
            {sideReady && (
              <>
                <NoteGrid
                  notes={side.notes}
                  docs={docs.sideDocs}
                  docHandlers={docs.cardHandlers}
                  {...loginGrid}
                  {...handlers}
                  inTrash={shownSection === 'trash'}
                />
                {sideEmpty && <p className="hint">Nothing here.</p>}
              </>
            )}
          </ViewLinks>
        </div>
      )}
      {sheet && (
        <NoteSheet
          key={sheet.opened.id}
          state={sheet}
          live={live}
          notes={main.notes}
          restore={restored.current?.id === sheet.opened.id ? restored.current : null}
          actions={actions}
          inTrash={viewOfNote(live ?? sheet.opened) === 'trash'}
          onSave={saveBody}
          onMore={openMore}
          onClose={close}
          onDone={() => {
            restored.current = null;
            done();
          }}
          onOpenNote={openNote}
          onLink={openTitle}
        />
      )}
    </div>
  );
}
