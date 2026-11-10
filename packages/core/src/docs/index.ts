export {
  listDocs,
  getDoc,
  createDoc,
  updateDoc,
  trashDoc,
  restoreDoc,
  deleteDocPermanently,
  saveDocBodyOnLeave,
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
export { linkedFrom, mentionedIn } from './links';
export type { LinkTarget } from './links';
export type { Promoted } from './api';
export type { Doc, DocsView, ListDocsOptions, DocChange, OutlineItem } from './types';
