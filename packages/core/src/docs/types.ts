export interface Doc {
  id: string;
  /** The first line of the body, without its markdown marker. */
  title: string;
  body: string;
  tags: string[];
  /** The note this doc was made from, while that note still exists. */
  fromNoteId: string | null;
  /** Kept out of everything AI does: no embeddings, never a source, never in a prompt. */
  aiExcluded: boolean;
  /** Null for a row read from a copy made before workspaces; read that as Main. */
  workspaceId?: string | null;
  /** Null at the top of its workspace, and for a row read from a copy made before folders. */
  folderId?: string | null;
  trashedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export type DocsView = 'docs' | 'trash';

export interface ListDocsOptions {
  view: DocsView;
  tag?: string;
  query?: string;
}

export interface DocChange {
  type: 'insert' | 'update' | 'delete';
  id: string;
}

export interface OutlineItem {
  /** Heading level, 1 to 6. */
  level: number;
  text: string;
  /** Index of the heading's line in the body. */
  line: number;
}
