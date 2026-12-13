export {
  listDocs,
  getDoc,
  createDoc,
  updateDoc,
  trashDoc,
  restoreDoc,
  deleteDocPermanently,
  deleteDocOnLeave,
  promoteNoteToDoc,
} from './api';
export { subscribeDocs } from './subscribe';
export {
  extractOutline,
  wordCount,
  readMinutes,
  isEmptyDoc,
  docExcerpt,
  noteBodyAsDoc,
} from './text';
export { linkedFrom, mentionedIn, wikiTarget } from './links';
export type { LinkTarget } from './links';
export type { Promoted } from './api';
export type { Doc, DocsView, ListDocsOptions, DocChange, OutlineItem } from './types';
export { badgeLabel, editedShort, topLine, wordsLabel } from './labels';
export { matchesDocFilter, mergeDocs } from './grid';
export { classify, codeEdges, continuation } from './edit/docLines';
export type { Edge as DocCodeEdge, Kind as DocLineKind, LineInfo } from './edit/docLines';
export { inlineTokens, syntaxRanges } from './edit/mdInline';
export type { InlineToken, InlineType } from './edit/mdInline';
export {
  backspace,
  enter,
  forwardDelete,
  pasteLines,
  shiftItem,
  splitBroken,
  toggleTask,
} from './edit/docEdit';
export type { Edit as DocEdit } from './edit/docEdit';
export { toggleMarker } from './edit/toggleMarker';
export {
  cellColumn,
  cellIndexAt,
  cellOffset,
  cellShown,
  cellValue,
  emptyRow,
  escapeCell,
  findTables,
  looksLikeHeader,
  separatorAligns,
  separatorRow,
  setCell,
  splitRow as splitTableRow,
  tsvToTable,
} from './edit/mdTable';
export type { Align, Cell as TableCell, TableSpan } from './edit/mdTable';
export {
  headerEnter,
  isEmptyRow,
  pasteTable,
  slashTable,
  tableBackspace,
  tableEnd,
  tableEnter,
  tableLeave,
  tableTab,
  tableVertical,
} from './edit/docTable';
export { removeEmptyTable, tableDelete } from './edit/docTableDelete';
export type { TableDelete } from './edit/docTableDelete';
export { cellKey, spotAt } from './edit/docCell';
export type { CellKey as DocCellKey, Spot as DocSpot } from './edit/docCell';
