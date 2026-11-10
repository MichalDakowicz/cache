import { useCallback, useMemo, useRef, useState } from 'react';
import { reminderFromBody as reminderAt, reminderLine, updateNote } from '@cache/core';
import type { Note, NotesView } from '@cache/core';
import { toast } from '../../lib/toast';
import { useDocsHost } from '../docs/useDocsHost';
import { Capture } from './Capture';
import { Filters } from './Filters';
import { NoteGrid } from './NoteGrid';
import { NoteSheet } from './NoteSheet';
import { ViewLinks } from './ViewLinks';
import { filterNotes, NO_FILTER, splitPinned, tagsInUse, type NoteFilter } from './noteFilters';
import { readResume } from './resume';
import { useCapture } from './useCapture';
import { useLayout } from './useLayout';
import { useClosingActions } from './useClosingActions';
import { useNoteActions } from './useNoteActions';
import { useNoteMenus } from './useNoteMenus';
import { useRestoreOnce } from './useRestoreOnce';
import { useNoteSheet } from './useNoteSheet';
import { useNotes } from './useNotes';

const VIEW_LABEL: Record<NotesView, string> = { notes: '', archive: 'Archive', trash: 'Trash' };

export function NotesScreen() {
  const [view, setView] = useState<NotesView>('notes');
  const [filter, setFilter] = useState<NoteFilter>(NO_FILTER);
  const [layout, setLayout] = useLayout();
  const data = useNotes(view);
  const docs = useDocsHost(view, filter);
  const plainActions = useNoteActions(data);
  const { reload, patchLocal } = data;

  const capture = useCapture(reload);
  const { sheet, live, open, close, done, openNote, openTitle, remind, wanted } = useNoteSheet(
    data.notes,
    data.loaded,
  );
  const actions = useClosingActions(plainActions, sheet?.opened.id, close);
  const openMore = useNoteMenus({ notes: data.notes, view, actions, open, remind });

  const notesRef = useRef(data.notes);
  notesRef.current = data.notes;
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const warned = useRef(false);
  const saveBody = useCallback(
    (id: string, body: string): Promise<boolean> => {
      const before = notesRef.current.find((n) => n.id === id)?.body ?? '';
      const wording = reminderLine(body);
      // only a changed "remind me …" line sets the reminder, so saves don't push it back
      const remindAt = wording && wording !== reminderLine(before) ? reminderAt(body) : undefined;
      patchLocal(id, { body, ...(remindAt ? { remindAt } : {}) });
      // one at a time, in order: each update is several requests, so an older body could land last
      const done = saves.current.then(async () => {
        try {
          await updateNote(id, { body, ...(remindAt ? { remindAt } : {}) });
        } catch {
          // the sheet retries on its own, so the toast shows once per failure streak
          if (!warned.current) toast('Could not reach the server');
          warned.current = true;
          return false;
        }
        warned.current = false;
        void reload();
        return true;
      });
      saves.current = done;
      return done;
    },
    [patchLocal, reload],
  );

  const restored = useRef(readResume());
  useRestoreOnce(restored, view, data, open, !!wanted);

  const changeView = (next: NotesView) => {
    setView(next);
    setFilter(NO_FILTER);
  };

  const tags = useMemo(() => tagsInUse([...data.notes, ...docs.all]), [data.notes, docs.all]);
  const shown = useMemo(() => filterNotes(data.notes, filter), [data.notes, filter]);
  const { pinned, rest } = useMemo(() => splitPinned(shown), [shown]);
  const inNotes = view === 'notes';
  const handlers = {
    layout,
    inTrash: view === 'trash',
    onOpen: open,
    onPin: actions.pin,
    onMore: openMore,
    onBody: (note: Note, body: string) => void saveBody(note.id, body),
    onLink: openTitle,
  };
  const docGrid = { docs: docs.docs, docHandlers: docs.cardHandlers };
  const filtered = filter.kind !== 'all' || filter.tag !== null;
  const empty = filtered && shown.length === 0 && docs.docs.length === 0;
  const hasRest = rest.length > 0 || docs.docs.length > 0;

  return (
    <div className="notes">
      {docs.open ? (
        docs.screen
      ) : (
        <div className="page">
          {inNotes && <Capture capture={capture} />}
          <Filters
            view={view}
            filter={filter}
            tags={tags}
            layout={layout}
            onView={changeView}
            onFilter={setFilter}
            onLayout={setLayout}
          />
          {inNotes && pinned.length > 0 ? (
            <>
              <p className="label section-label">Pinned</p>
              <NoteGrid notes={pinned} {...handlers} />
              {hasRest && <p className="label section-label">Everything else</p>}
              <NoteGrid notes={rest} {...docGrid} {...handlers} />
            </>
          ) : (
            <>
              {VIEW_LABEL[view] && <p className="label section-label">{VIEW_LABEL[view]}</p>}
              <NoteGrid notes={shown} {...docGrid} {...handlers} />
              {empty && <p className="hint">Nothing here.</p>}
            </>
          )}
          <ViewLinks view={view} onView={changeView} />
        </div>
      )}
      {sheet && (
        <NoteSheet
          key={sheet.opened.id}
          state={sheet}
          live={live}
          notes={data.notes}
          restore={restored.current?.id === sheet.opened.id ? restored.current : null}
          actions={actions}
          inTrash={view === 'trash'}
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
