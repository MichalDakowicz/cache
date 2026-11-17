import { parseDoc, parseNote, selectDocView, selectView } from '@cache/core';
import type { Doc, DocsView, Note, NotesView, ViewRow } from '@cache/core';
import { rememberBase } from './bases';

export const noteFromRow = (r: ViewRow): Note => rememberBase(parseNote(r), r.base);

export const docFromRow = (r: ViewRow): Doc => rememberBase(parseDoc(r), r.base);

/** One view of the local notes: pinned first, then the most recently edited. */
export const selectNotes = (rows: ViewRow[], view: NotesView): Note[] =>
  selectView(rows.map(noteFromRow), view);

/** One view of the local docs, the most recently edited first. */
export const selectDocs = (rows: ViewRow[], view: DocsView): Doc[] =>
  selectDocView(rows.map(docFromRow), view);
