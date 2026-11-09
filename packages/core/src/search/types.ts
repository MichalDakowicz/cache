export type SearchKind = 'note' | 'doc';

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  snippet: string;
  updatedAt: string;
  /** Higher is better. Only comparable within one query. */
  rank: number;
}

export interface SearchOptions {
  /** Per kind, before the merged list is cut to the same number. */
  limit?: number;
  /** Defaults to both. */
  kinds?: SearchKind[];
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
