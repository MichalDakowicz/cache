import type { ContentTable } from './types';

/** One embedded piece of a note or doc, as the server's `embeddings` table holds it. */
export interface PieceRecord {
  table: ContentTable;
  id: string;
  chunk: number;
  heading: string;
  content: string;
  vector: Float32Array;
}

/** What the device knows of an item's vectors: the source hash and model they were built for. */
export interface PieceItem {
  table: ContentTable;
  id: string;
  hash: string;
  model: string;
  /** How many pieces were stored, so a server that re-chunked under the same hash is noticed. */
  pieces: number;
}

/**
 * Vectors synced down for offline meaning search. They live in the local copy so every wipe of it
 * takes them too.
 */
export interface PieceStore {
  getPieceItems(): Promise<PieceItem[]>;
  getPieces(): Promise<PieceRecord[]>;
  /** Replaces everything held for one item; a null `item` just removes it. */
  writePieces(
    table: ContentTable,
    id: string,
    item: PieceItem | null,
    pieces: PieceRecord[],
  ): Promise<void>;
  clearPieces(): Promise<void>;
}
