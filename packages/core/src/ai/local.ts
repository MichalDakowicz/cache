import { keyValueStore } from '../platform/keyValue';
import { clearOwnOllama } from './own/settings';
import type { KeptQuestion, SaveChoice } from './types';

export const OFFLINE_CHATS_KEY = 'cache-ai-offline';
const KEPT_KEY = 'cache-ai-kept';
const SAVE_KEY = 'cache-ai-save';

export const DEFAULT_SAVE_CHOICE: SaveChoice = {
  title: true,
  answer: true,
  markers: true,
  sources: true,
  as: 'note',
};

function read(key: string): unknown {
  try {
    return JSON.parse(keyValueStore().getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    keyValueStore().setItem(key, JSON.stringify(value));
  } catch {
    // storage blocked or full: the question is then simply not kept
  }
}

const isKept = (k: unknown): k is KeptQuestion => {
  const o = k as Partial<KeptQuestion> | null;
  return (
    typeof o?.id === 'string' &&
    typeof o.q === 'string' &&
    (o.mode === 'ask' || o.mode === 'find' || o.mode === 'research') &&
    (o.web === undefined || typeof o.web === 'boolean') &&
    typeof o.createdAt === 'string' &&
    (o.chatId === null || typeof o.chatId === 'string')
  );
};

/** Questions asked while the server was out of reach, oldest first. Plain text, never secrets. */
export function listKept(): KeptQuestion[] {
  const raw = read(KEPT_KEY);
  return Array.isArray(raw) ? raw.filter(isKept) : [];
}

/** `epoch`: the wipe epoch the asking run started in; after a wipe nothing is kept. */
export function keepQuestion(question: KeptQuestion, epoch?: number): void {
  if (epoch !== undefined && epoch !== wipes) return;
  write(KEPT_KEY, [...listKept().filter((k) => k.id !== question.id), question]);
}

export function dropKept(id: string): void {
  write(
    KEPT_KEY,
    listKept().filter((k) => k.id !== id),
  );
}

export function loadSaveChoice(): SaveChoice {
  const raw = read(SAVE_KEY) as Partial<SaveChoice> | null;
  const on = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  return {
    title: on(raw?.title, true),
    answer: on(raw?.answer, true),
    markers: on(raw?.markers, true),
    sources: on(raw?.sources, true),
    as: raw?.as === 'doc' ? 'doc' : 'note',
  };
}

export function storeSaveChoice(choice: SaveChoice): void {
  write(SAVE_KEY, choice);
}

let wipes = 0;

/** Counts the wipes of this device's AI text: work that started before one must not write after it. */
export const aiLocalEpoch = (): number => wipes;

/** Part of leaving a device: kept questions and chats answered offline are the owner's text and must not stay behind. */
export function clearAiLocal(): void {
  wipes += 1;
  try {
    keyValueStore().removeItem(KEPT_KEY);
    keyValueStore().removeItem(OFFLINE_CHATS_KEY);
    keyValueStore().removeItem(SAVE_KEY);
    clearOwnOllama();
  } catch {
    // storage blocked: nothing was written either
  }
}
