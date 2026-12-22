import { useBlockFileDrop } from '../../lib/useBlockFileDrop';
import { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles.narrow.notes.css';
import { useDocsHost } from '../docs/useDocsHost';
import { useCurrentWorkspace } from '../workspaces/useCurrentWorkspace';
import { WorkspaceSheets } from '../workspaces/WorkspaceSheets';
import {
  placeLabel,
  type Doc,
  type Note,
  showTrashedLogins,
  filterNotes,
  NO_FILTER,
  splitPinned,
  tagsInUse,
  type NoteFilter,
  viewOfNote,
} from '@cache/core';
import { useTrashedLogins } from '../vault/useTrashedLogins';
import { useTrashedEnvs } from '../envs/useTrashedEnvs';
import { Capture } from './Capture';
import { FolderRow } from '../folders/FolderRow';
import { useFolderDrag } from '../folders/useFolderDrag';
import { Filters } from './Filters';
import { NoteGrid } from './NoteGrid';
import { NoteSheet } from './NoteSheet';
import { ViewLinks } from './ViewLinks';
import { useHoldsViews } from './useHoldsViews';
import { readResume } from './resume';
import { saveNoteBody } from './saveNoteBody';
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
  const workspace = useCurrentWorkspace();
  const docs = useDocsHost(filter, section, workspace.level);
  const folderRows = useMemo(() => [...main.rows, ...docs.rows], [main.rows, docs.rows]);
  const trashed = useTrashedLogins(section === 'trash');
  const trashedEnvs = useTrashedEnvs(section === 'trash');
  const plainActions = useNoteActions();

  // only the capture bar and the sheet take files; a card does not, and the browser must not open one
  useBlockFileDrop();
  const capture = useCapture();
  const { sheet, live, open, close, done, openNote, openTitle, remind, wanted } = useNoteSheet(
    data.notes,
    data.loaded,
    main.notes,
  );
  const actions = useClosingActions(plainActions, sheet?.opened.id, close);
  const openMore = useNoteMenus({ notes: data.notes, actions, open, remind });

  const root = useRef<HTMLDivElement>(null);
  useFolderDrag(root, ({ table, id }) =>
    table === 'notes'
      ? [...data.notes, ...side.notes].find((n) => n.id === id)
      : [...docs.all, ...docs.sideDocs].find((d) => d.id === id),
  );

  const restored = useRef(readResume());
  useRestoreOnce(restored, 'notes', main, open, !!wanted);

  // a tag of another workspace has nothing to filter here
  useEffect(() => setFilter(NO_FILTER), [workspace.current, workspace.folder]);
  const here = useMemo(() => workspace.level(main.notes), [workspace.level, main.notes]);
  const tags = useMemo(() => tagsInUse([...here, ...docs.all]), [here, docs.all]);
  const shown = useMemo(() => filterNotes(here, filter), [here, filter]);
  const { pinned, rest } = useMemo(() => splitPinned(shown), [shown]);
  const handlers = {
    layout,
    inTrash: false,
    onOpen: open,
    onPin: actions.pin,
    onMore: openMore,
    onLink: openTitle,
  };
  // Archive and Trash are shared by every workspace, so their cards say where they are from:
  // "School › Maths" with several workspaces, or whenever the item sits in a folder
  const placeName = useMemo(
    () => (item: Note | Doc) =>
      workspace.live.length > 1 || typeof item.folderId === 'string'
        ? placeLabel(item, workspace.all, workspace.folders)
        : '',
    [workspace.live.length, workspace.all, workspace.folders],
  );
  const docGrid = { docs: docs.docs, docHandlers: docs.cardHandlers };
  const filtered = filter.tag !== null;
  const bare =
    workspace.current !== null &&
    main.loaded &&
    docs.loaded &&
    here.length === 0 &&
    docs.all.length === 0;
  // an empty workspace still reaches the Archive and Trash that every workspace shares
  const holdsViews = useHoldsViews(bare);
  // the sections show everything: a filter only narrows the notes above them
  const secrets = showTrashedLogins(section ?? 'notes', trashed.open, false)
    ? [trashed, trashedEnvs]
    : [];
  const sideReady = side.loaded && (shownSection === 'archive' || docs.sideLoaded);
  const sideEmpty =
    sideReady &&
    side.notes.length === 0 &&
    docs.sideDocs.length === 0 &&
    secrets.every((s) => s.items.length === 0);
  const empty = filtered && shown.length === 0 && docs.docs.length === 0;
  const hasRest = rest.length > 0 || docs.docs.length > 0;

  return (
    <div className="notes" ref={root}>
      <WorkspaceSheets />
      {docs.open && docs.screen}
      {/* a closing doc shrinks over the grid, which is already back under it */}
      {(!docs.open || docs.closing) && (
        <div className={`page${bare ? ' is-empty' : ''}${holdsViews ? ' has-views' : ''}`}>
          <Capture capture={capture} />
          <Filters
            workspace={workspace}
            filter={filter}
            tags={tags}
            layout={layout}
            onFilter={setFilter}
            onLayout={setLayout}
          />
          <FolderRow {...workspace} rows={folderRows} />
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
                  secrets={secrets}
                  {...handlers}
                  inTrash={shownSection === 'trash'}
                  placeName={placeName}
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
          onSave={saveNoteBody}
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
