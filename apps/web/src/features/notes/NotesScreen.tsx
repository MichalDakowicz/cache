import { useCallback, useMemo, useState } from 'react';
import { updateNote } from '@cache/core';
import type { Note, NotesView } from '@cache/core';
import { toast } from '../../lib/toast';
import { Capture } from './Capture';
import { Filters } from './Filters';
import { NoteGrid } from './NoteGrid';
import { NoteSheet } from './NoteSheet';
import { filterNotes, NO_FILTER, splitPinned, tagsInUse, type NoteFilter } from './noteFilters';
import { useCapture } from './useCapture';
import { useLayout } from './useLayout';
import { useNoteActions } from './useNoteActions';
import { useNoteMenus } from './useNoteMenus';
import { useNoteSheet } from './useNoteSheet';
import { useNotes } from './useNotes';

const VIEW_LABEL: Record<NotesView, string> = { notes: '', archive: 'Archive', trash: 'Trash' };

export function NotesScreen() {
  const [view, setView] = useState<NotesView>('notes');
  const [filter, setFilter] = useState<NoteFilter>(NO_FILTER);
  const [layout, setLayout] = useLayout();
  const data = useNotes(view);
  const actions = useNoteActions(data);
  const { reload, patchLocal } = data;

  const capture = useCapture(reload);
  const { sheet, live, open, close, done } = useNoteSheet(data.notes, data.loaded);
  const openMore = useNoteMenus({ notes: data.notes, view, actions, open });

  const saveBody = useCallback(
    (id: string, body: string) => {
      patchLocal(id, { body });
      updateNote(id, { body }).then(reload, () => toast('Could not reach the server'));
    },
    [patchLocal, reload],
  );

  const tags = useMemo(() => tagsInUse(data.notes), [data.notes]);
  const shown = useMemo(() => filterNotes(data.notes, filter), [data.notes, filter]);
  const { pinned, rest } = useMemo(() => splitPinned(shown), [shown]);
  const inNotes = view === 'notes';
  const handlers = {
    layout,
    inTrash: view === 'trash',
    onOpen: open,
    onPin: actions.pin,
    onMore: openMore,
    onBody: (note: Note, body: string) => saveBody(note.id, body),
  };

  return (
    <div className="notes">
      <div className="page">
        {inNotes && <Capture capture={capture} />}
        <Filters
          view={view}
          filter={filter}
          tags={tags}
          layout={layout}
          onView={(next) => {
            setView(next);
            setFilter(NO_FILTER);
          }}
          onFilter={setFilter}
          onLayout={setLayout}
        />
        {inNotes && pinned.length > 0 ? (
          <>
            <p className="label section-label">Pinned</p>
            <NoteGrid notes={pinned} {...handlers} />
            {rest.length > 0 && <p className="label section-label">Everything else</p>}
            <NoteGrid notes={rest} {...handlers} />
          </>
        ) : (
          <>
            {VIEW_LABEL[view] && <p className="label section-label">{VIEW_LABEL[view]}</p>}
            <NoteGrid notes={shown} {...handlers} />
          </>
        )}
      </div>
      {sheet && (
        <NoteSheet
          state={sheet}
          live={live}
          actions={actions}
          inTrash={view === 'trash'}
          onSave={saveBody}
          onMore={openMore}
          onClose={close}
          onDone={done}
        />
      )}
    </div>
  );
}
