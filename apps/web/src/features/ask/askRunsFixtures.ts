import type { AskEvent } from '@cache/core';
import { runKey, type RunInit } from './askRuns';

export const init = (over: Partial<RunInit> = {}): RunInit => ({
  key: runKey('c', 0),
  chatId: 'c',
  position: 0,
  mode: 'ask',
  question: 'q?',
  settings: { model: 'm', contextK: 8, think: 'off', web: false, tools: [] },
  history: [],
  about: undefined,
  fresh: false,
  ...over,
});

export async function* events(list: (AskEvent | Error)[]): AsyncGenerator<AskEvent> {
  for (const e of list) {
    if (e instanceof Error) throw e;
    yield e;
  }
}

export const flush = () => new Promise((r) => setTimeout(r, 0));
