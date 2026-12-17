export const TINTS = ['sand', 'sage', 'slate', 'clay', 'mist'] as const;
export type Tint = (typeof TINTS)[number];

export interface ChecklistItem {
  /** Position among the checklist items of the body, used by toggleChecklistItem. */
  index: number;
  text: string;
  checked: boolean;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  checklist: ChecklistItem[];
  tags: string[];
  pinned: boolean;
  tint: Tint | null;
  /** Kept out of everything AI does: no embeddings, never a source, never in a prompt. */
  aiExcluded: boolean;
  /** Null for a row read from a copy made before workspaces; read that as Main. */
  workspaceId?: string | null;
  /** Null at the top of its workspace, and for a row read from a copy made before folders. */
  folderId?: string | null;
  archivedAt: string | null;
  trashedAt: string | null;
  remindAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export type NotesView = 'notes' | 'archive' | 'trash';

export interface ListNotesOptions {
  view: NotesView;
  tag?: string;
  query?: string;
}

export interface NotePatch {
  title?: string;
  body?: string;
  remindAt?: string | null;
}

export interface NoteChange {
  type: 'insert' | 'update' | 'delete';
  id: string;
}
