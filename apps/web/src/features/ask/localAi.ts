import { useEffect } from 'react';
import { readOwnOllama, type ChatModelInfo } from '@cache/core';
import { ownReady, refreshOwn, type OwnChatModel, type OwnView } from '../ai/ownStatus';
import { useOwnOllama } from '../ai/useOwnOllama';

/** Looks at the Ollama on this computer now, then says whether it can answer. */
export async function localReady(): Promise<boolean> {
  if (!readOwnOllama().on) return false;
  await refreshOwn().catch(() => undefined);
  return ownReady();
}

/** This computer's chat models as the model popover lists them. */
export const localInfos = (models: OwnChatModel[]): ChatModelInfo[] =>
  models.map((m) => ({
    name: m.name,
    sizeBytes: m.size,
    contextLength: m.contextMax ?? null,
    thinking: m.thinks,
    tools: m.tools,
  }));

/** The model picked for this chat when this computer has it, else the one chosen in Settings. */
export const localModelOf = (picked: string | undefined, own: OwnView): string | null =>
  picked && own.chatModels.some((m) => m.name === picked) ? picked : own.chatModel;

export interface LocalAi {
  /** The server is away and the Ollama here is ready: questions are answered on this computer. */
  local: boolean;
  /** The model that would answer here. */
  model: string | null;
  infos: ChatModelInfo[];
  own: OwnView;
}

/** Whether Ask answers on this computer right now, from what the last look found. */
export function useLocalAi(offline: boolean, picked?: string): LocalAi {
  const own = useOwnOllama();
  // the server is away: a fresh look at Ollama, so the chip and popover are not a stale guess
  useEffect(() => {
    if (offline && readOwnOllama().on) void refreshOwn();
  }, [offline]);
  const usable = own.state !== 'off' && own.state !== 'unreachable' && own.chatModel !== null;
  return {
    local: offline && usable,
    model: localModelOf(picked, own),
    infos: localInfos(own.chatModels),
    own,
  };
}
