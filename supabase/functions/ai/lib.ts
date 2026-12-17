// Pure helpers, no Deno APIs, so vitest can import them too.

export const EMBED_DIMS = 768;
export const CONTEXT_OPTIONS = [4, 8, 16, 32, 128] as const;
export type ContextK = (typeof CONTEXT_OPTIONS)[number];

export const DEFAULT_CATCHUP = 8;
export const MAX_CATCHUP = 16;
export const DEFAULT_SEARCH_LIMIT = 20;
export const MAX_SEARCH_LIMIT = 50;
export const MAX_QUERY = 500;
export const MAX_TSQ = 1000;
const MAX_MODELS = 50;

export type Kind = 'note' | 'doc';

export type Request =
  | { op: 'status' }
  | { op: 'warm' }
  | { op: 'embed'; kind: Kind; id: string }
  | { op: 'catchup'; limit: number }
  | { op: 'search'; q: string; tsq: string; lim: number; workspace?: string; folder?: string }
  | {
      op: 'settings';
      chatModel: string | null;
      contextK: ContextK | null;
      searchModel: string | null;
      web?: boolean;
    };

export type Settings = { chatModel: string; contextK: ContextK; searchModel: string };
export type ChatModel = { name: string; sizeBytes: number; contextLength: number };
export type EmbedModel = { name: string; sizeBytes: number; dims: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
export const isModelName = (v: unknown): v is string => typeof v === 'string' && MODEL_NAME.test(v);
/** Ollama treats a name without a tag as :latest, so both spellings are one model. */
export const canonicalModel = (name: string): string => name.replace(/:latest$/, '');

const isContextK = (v: unknown): v is ContextK =>
  typeof v === 'number' && (CONTEXT_OPTIONS as readonly number[]).includes(v);

function intIn(v: unknown, min: number, max: number, fallback: number): number | null {
  if (v === undefined) return fallback;
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

/** The request body as a typed op, or null when anything in it is off. */
export function parseRequest(body: unknown): Request | null {
  if (!isRecord(body)) return null;
  switch (body.op) {
    case 'status':
      return { op: 'status' };
    case 'warm':
      return { op: 'warm' };
    case 'embed':
      return (body.kind === 'note' || body.kind === 'doc') && isUuid(body.id)
        ? { op: 'embed', kind: body.kind, id: body.id.toLowerCase() }
        : null;
    case 'catchup': {
      const limit = intIn(body.limit, 1, MAX_CATCHUP, DEFAULT_CATCHUP);
      return limit === null ? null : { op: 'catchup', limit };
    }
    case 'search': {
      const lim = intIn(body.lim, 1, MAX_SEARCH_LIMIT, DEFAULT_SEARCH_LIMIT);
      const tsq = body.tsq === undefined ? '' : body.tsq;
      if (typeof body.q !== 'string') return null;
      if (typeof tsq !== 'string' || tsq.length > MAX_TSQ || lim === null) return null;
      // The meaning half only needs the start of a long query; the words half has its own limit.
      if (body.workspace !== undefined && body.workspace !== null && !isUuid(body.workspace)) return null;
      if (body.folder !== undefined && body.folder !== null && !isUuid(body.folder)) return null;
      return {
        op: 'search',
        q: body.q.slice(0, MAX_QUERY).trim(),
        tsq,
        lim,
        ...(typeof body.workspace === 'string' ? { workspace: body.workspace.toLowerCase() } : {}),
        ...(typeof body.folder === 'string' ? { folder: body.folder.toLowerCase() } : {}),
      };
    }
    case 'settings': {
      const { chatModel, contextK, searchModel, web } = body;
      if (web !== undefined && typeof web !== 'boolean') return null;
      if (chatModel !== undefined && !isModelName(chatModel)) return null;
      if (searchModel !== undefined && !isModelName(searchModel)) return null;
      if (contextK !== undefined && !isContextK(contextK)) return null;
      return {
        op: 'settings',
        chatModel: chatModel === undefined ? null : canonicalModel(chatModel),
        contextK: contextK ?? null,
        searchModel: searchModel === undefined ? null : canonicalModel(searchModel),
        ...(web === undefined ? {} : { web }),
      };
    }
    default:
      return null;
  }
}

/** The stored settings row as the client sees it; null when the row is not what the schema says. */
export function shapeSettings(row: unknown): Settings | null {
  if (!isRecord(row)) return null;
  const { chat_model: chatModel, context_k: contextK, search_model: searchModel } = row;
  if (typeof chatModel !== 'string' || typeof searchModel !== 'string' || !isContextK(contextK)) {
    return null;
  }
  return {
    chatModel: canonicalModel(chatModel),
    contextK,
    searchModel: canonicalModel(searchModel),
  };
}

/** Installed models from an Ollama /api/tags payload (names and sizes only). */
export function parseTags(payload: unknown): { name: string; sizeBytes: number }[] {
  if (!isRecord(payload) || !Array.isArray(payload.models)) return [];
  const out: { name: string; sizeBytes: number }[] = [];
  for (const m of payload.models) {
    if (!isRecord(m) || !isModelName(m.name)) continue;
    out.push({ name: canonicalModel(m.name), sizeBytes: typeof m.size === 'number' && m.size >= 0 ? m.size : 0 });
  }
  return out.slice(0, MAX_MODELS);
}

/** A model's numbers live under its architecture's prefix, e.g. gemma3.context_length. */
function info(show: Record<string, unknown>, field: string): number {
  const mi = show.model_info;
  if (!isRecord(mi)) return 0;
  const arch = mi['general.architecture'];
  const direct = typeof arch === 'string' ? mi[`${arch}.${field}`] : undefined;
  const found =
    typeof direct === 'number'
      ? direct
      : Object.entries(mi).find(([k, v]) => k.endsWith(`.${field}`) && typeof v === 'number')?.[1];
  return typeof found === 'number' && found > 0 ? found : 0;
}

export type Classified =
  | { type: 'chat'; model: ChatModel }
  | { type: 'embed'; model: EmbedModel }
  | null;

/** Puts one installed model in the chat or embedding list from its /api/show capabilities. */
export function classifyModel(name: string, sizeBytes: number, show: unknown): Classified {
  if (!isRecord(show) || !Array.isArray(show.capabilities)) return null;
  if (show.capabilities.includes('embedding')) {
    return { type: 'embed', model: { name, sizeBytes, dims: info(show, 'embedding_length') } };
  }
  if (show.capabilities.includes('completion')) {
    return { type: 'chat', model: { name, sizeBytes, contextLength: info(show, 'context_length') } };
  }
  return null;
}

/** Whether a model can be the search model: an embedding model of the column's width. */
export const usableForSearch = (m: EmbedModel): boolean => m.dims === EMBED_DIMS;

/** The count rows from ai_index_counts(), as the status `index` field. */
export function shapeIndex(rows: unknown): { total: number; indexed: number; waiting: number } {
  const row = Array.isArray(rows) ? rows[0] : rows;
  const total = isRecord(row) && typeof row.total === 'number' ? Math.max(0, row.total) : 0;
  const indexed = isRecord(row) && typeof row.indexed === 'number' ? row.indexed : 0;
  const ok = Math.min(Math.max(0, indexed), total);
  return { total, indexed: ok, waiting: total - ok };
}

/** The `remaining` of a catch-up: rows that are not up to date and still worth another try. */
export function pendingOf(rows: unknown): number {
  const row = Array.isArray(rows) ? rows[0] : rows;
  return isRecord(row) && typeof row.pending === 'number' ? Math.max(0, row.pending) : 0;
}

/** What a search needs: the query embedded for meaning, or words only (an empty query has none). */
export const searchPlan = (q: string, tsq: string): { meaning: boolean; empty: boolean } => ({
  meaning: q.trim() !== '',
  empty: q.trim() === '' && tsq.trim() === '',
});

/** The vectors from an Ollama /api/embed payload, or null unless there is one per input. */
export function parseEmbeddings(payload: unknown, expected: number): number[][] | null {
  if (!isRecord(payload) || !Array.isArray(payload.embeddings)) return null;
  if (payload.embeddings.length !== expected) return null;
  for (const v of payload.embeddings) {
    if (!Array.isArray(v) || v.length !== EMBED_DIMS) return null;
    if (!v.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  }
  return payload.embeddings as number[][];
}

/** pgvector's text form, which PostgREST casts to the column type. */
export const vectorLiteral = (v: number[]): string => `[${v.join(',')}]`;

/** The address shown read-only in Settings: the configured URL without a trailing slash. */
export const normalizeBase = (url: string): string => url.trim().replace(/\/+$/, '');
