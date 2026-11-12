import type { SearchResult } from '../search';

export type ContextK = 4 | 8 | 16 | 32 | 128;

export interface AiSettings {
  chatModel: string;
  contextK: ContextK;
  searchModel: string;
}

export interface AiStatus {
  /** Ollama answered on the server. */
  reachable: boolean;
  /** Where the server reaches Ollama; set on the server, shown read-only. */
  address: string;
  chatModels: { name: string; sizeBytes: number; contextLength: number }[];
  embedModels: { name: string; sizeBytes: number; dims: number }[];
  settings: AiSettings;
  /** Notes and docs that are not trashed. */
  index: { total: number; indexed: number; waiting: number };
}

export interface AiSearchAnswer {
  /** The meaning part answered in time; false: words only. */
  meaning: boolean;
  results: SearchResult[];
}
