export type SearchKind = 'note' | 'doc';

/** Wrap hits inside a snippet. Private-use characters, so real text never contains them. */
export const MARK_START = '';
export const MARK_END = '';

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  /** A short run of the body; hits sit between MARK_START and MARK_END (see snippetSegments). */
  snippet: string;
  updatedAt: string;
  pinned: boolean;
  tags: string[];
  /** Higher is better. Only comparable within one query. */
  rank: number;
}

export interface SearchOptions {
  limit?: number;
  /** Only this workspace's notes and docs; absent or null means all of them. */
  workspace?: string | null;
  /** Only this folder and the folders below it; absent or null means the whole workspace scope. */
  folder?: string | null;
}

/**
 * Vault and env names are ciphertext on the server, so they are never searched there.
 * When the vault exists, a source decrypts and matches on this device only and is merged
 * by the caller; nothing about it reaches the server.
 */
export interface LocalSearchHit {
  kind: 'vault' | 'env';
  id: string;
  title: string;
  hint: string;
}

export type LocalSearchSource = (query: string) => Promise<LocalSearchHit[]>;
