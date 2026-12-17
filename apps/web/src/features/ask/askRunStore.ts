import { useSyncExternalStore } from 'react';
import type { AskAbout, AskHistoryTurn, AskMode, Place, ToolStep } from '@cache/core';
import type { ChatSettings } from './chatSettings';
import type { ResearchView } from './researchSteps';
import type { AnySource } from './sources';
import type { PendingCall } from './toolSteps';

/** `waiting`: paused on a tool call until the owner allows or denies it. */
export type RunState = 'running' | 'done' | 'stopped' | 'failed' | 'needs-server' | 'waiting';

/**
 * One question being answered. Kept outside React so leaving the page does not stop it:
 * it finishes and saves into its chat.
 */
export interface Run {
  key: string;
  chatId: string | null;
  position: number;
  mode: AskMode;
  question: string;
  model: string | null;
  searched: number | null;
  /** Notes first, then (research) web pages, then tool results, numbered in one sequence. */
  sources: AnySource[] | null;
  /** The web part of a research run; null for Ask and Find. */
  research: ResearchView | null;
  /** The tool calls so far, in order (skipped servers included). */
  tools: ToolStep[];
  /** The tool being called right now. */
  calling: { server: string; tool: string } | null;
  /** The call the run is paused on (state `waiting`). */
  pending: PendingCall | null;
  meaning: boolean;
  writing: string | null;
  thinking: string;
  thinkSeconds: number;
  answer: string;
  state: RunState;
  keptId: string | null;
  savedId: string | null;
  /** Being answered by the Ollama on this computer, from the local copy. */
  local: boolean;
}

export const FIND_KEY = 'find';
export const runKey = (chatId: string, position: number): string => `${chatId}:${position}`;

export interface RunInit {
  key: string;
  chatId: string | null;
  position: number;
  mode: AskMode;
  question: string;
  settings: ChatSettings;
  history: AskHistoryTurn[];
  about: AskAbout | undefined;
  /** The chat was made for this question: if the server is away it is not left empty. */
  fresh: boolean;
  /** Answer on this computer: the server is away and this computer's Ollama is ready. */
  local?: boolean | undefined;
  /** A kept question being sent: it waits for the server and is never answered here by itself. */
  fromKept?: boolean | undefined;
  /** Try again: the id of the saved turn this answer replaces. */
  retryOf?: string | undefined;
  /**
   * The place it was asked in (workspace null: every one; a folder narrows it), fixed when the
   * question was submitted. Unrecorded searches every workspace.
   */
  scope?: Place | undefined;
}

let runs = new Map<string, Run>();
let settled = 0;
export const controllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();

export const getRun = (key: string): Run | undefined => runs.get(key);
export const putRun = (run: Run): void => {
  runs.set(run.key, run);
};
export const removeRun = (key: string): boolean => runs.delete(key);
export const allRuns = (): Run[] => [...runs.values()];
export const clearRuns = (): void => {
  runs = new Map();
};

export function emit(): void {
  runs = new Map(runs);
  listeners.forEach((l) => l());
}

export function patch(key: string, change: Partial<Run>): void {
  const run = runs.get(key);
  if (run) {
    runs.set(key, { ...run, ...change });
    emit();
  }
}

export const markSettled = (): void => {
  settled += 1;
};

const staleListeners = new Set<(chatId: string) => void>();

/** A chat whose saved turns changed elsewhere: an open page reads it again. */
export const markChatStale = (chatId: string): void => staleListeners.forEach((l) => l(chatId));

export function onChatStale(l: (chatId: string) => void): () => void {
  staleListeners.add(l);
  return () => {
    staleListeners.delete(l);
  };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const useRuns = (): ReadonlyMap<string, Run> => useSyncExternalStore(subscribe, () => runs);

/** Counts finished and saved runs, so lists such as Recent refresh once, not on every token. */
export const useSettled = (): number => useSyncExternalStore(subscribe, () => settled);

export const runsOf = (chatId: string): Run[] => allRuns().filter((r) => r.chatId === chatId);
