import {
  aiStatus,
  canonicalModel,
  countReady,
  ownShow,
  ownTags,
  readOwnOllama,
  subscribeOwn,
  writeOwnOllama,
  type OwnModel,
  type OwnShow,
} from '@cache/core';

export type OwnState = 'off' | 'unreachable' | 'nomodel' | 'pulling' | 'syncing' | 'ready';

export interface OwnChatModel {
  name: string;
  /** Bytes on disk. */
  size: number;
  contextMax: number | undefined;
  thinks: boolean;
  tools: boolean;
}

export type OwnProgress =
  { kind: 'pull'; pct: number } | { kind: 'sync'; done: number; total: number } | null;

export interface OwnView {
  state: OwnState;
  /** Ollama has been asked at least once since the setting was read; before that nothing is known. */
  checked: boolean;
  url: string;
  /** The model Ask and Find use on this computer: the chosen one, else the first installed. */
  chatModel: string | null;
  chatModels: OwnChatModel[];
  /** The server's search model as last seen; null until this device has seen it once. */
  searchModel: string | null;
  /** Notes and docs with vectors on this computer. */
  readyCount: number;
  progress: OwnProgress;
}

let reach: 'unknown' | 'up' | 'down' = 'unknown';
let installed: string[] = [];
let chatModels: OwnChatModel[] = [];
let pullPct: number | null = null;
let sync: { done: number; total: number } | null = null;
let ready = 0;
let snapshot: OwnView | null = null;
const listeners = new Set<() => void>();
const classified = new Map<string, OwnShow | null>();

function build(): OwnView {
  const own = readOwnOllama();
  const search = own.searchModel && canonicalModel(own.searchModel);
  const chosen = chatModels.some((m) => m.name === own.chatModel)
    ? own.chatModel
    : (chatModels[0]?.name ?? null);
  const state: OwnState = !own.on
    ? 'off'
    : reach !== 'up'
      ? 'unreachable'
      : search && !installed.includes(search)
        ? pullPct === null
          ? 'nomodel'
          : 'pulling'
        : sync
          ? 'syncing'
          : 'ready';
  return {
    state,
    checked: reach !== 'unknown',
    url: own.url,
    chatModel: chosen,
    chatModels,
    searchModel: own.searchModel,
    readyCount: ready,
    progress:
      state === 'pulling' && pullPct !== null
        ? { kind: 'pull', pct: pullPct }
        : sync
          ? { kind: 'sync', ...sync }
          : null,
  };
}

function emit(): void {
  snapshot = null;
  listeners.forEach((fn) => fn());
}

export const ownView = (): OwnView => (snapshot ??= build());

export function subscribeOwnView(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Whether this computer's Ollama can answer right now: the setting is on and the last look found
 * it running with a chat model. Cheap; `refreshOwn` is what looks.
 */
export const ownReady = (): boolean => {
  const v = ownView();
  return v.state !== 'off' && reach === 'up' && v.chatModel !== null;
};

/** Pulling the search model: set by ownPull.ts, shown as the row's progress. */
export function setPullProgress(pct: number | null): void {
  pullPct = pct;
  emit();
}

export function setSyncProgress(next: { done: number; total: number } | null): void {
  sync = next;
  emit();
}

export async function refreshReady(): Promise<void> {
  ready = await countReady().catch(() => 0);
  emit();
}

async function classify(models: OwnModel[], url: string): Promise<OwnChatModel[]> {
  const out: OwnChatModel[] = [];
  for (const m of models) {
    const id = `${m.name}:${m.sizeBytes}`;
    if (!classified.has(id)) classified.set(id, await ownShow(url, m.name).catch(() => null));
    const show = classified.get(id);
    if (show?.chat) {
      out.push({
        name: m.name,
        size: m.sizeBytes,
        contextMax: show.contextLength ?? undefined,
        thinks: show.thinking,
        tools: show.tools,
      });
    }
  }
  return out;
}

let looking: Promise<OwnView> | null = null;

/** Asks the Ollama on this computer what it has; one look at a time. */
export function refreshOwn(): Promise<OwnView> {
  looking ??= look().finally(() => {
    looking = null;
  });
  return looking;
}

async function look(): Promise<OwnView> {
  const own = readOwnOllama();
  if (!own.on) {
    reach = 'unknown';
    installed = [];
    chatModels = [];
    ready = 0;
    emit();
    return ownView();
  }
  try {
    const models = await ownTags(own.url);
    installed = models.map((m) => m.name);
    chatModels = await classify(models, own.url);
    reach = 'up';
  } catch {
    // the last list stays, so a disabled model select is never an empty box
    reach = 'down';
    installed = [];
  }
  // the search model is the server's choice: ask once while online so it works offline later
  if (!readOwnOllama().searchModel && navigator.onLine) await aiStatus().catch(() => undefined);
  const first = chatModels[0]?.name;
  if (reach === 'up' && first && !chatModels.some((m) => m.name === own.chatModel)) {
    writeOwnOllama({ chatModel: first });
  }
  await refreshReady();
  return ownView();
}

// a changed setting changes what everything shows, before any new look has answered
subscribeOwn(emit);
