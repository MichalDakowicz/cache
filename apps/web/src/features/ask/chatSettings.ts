import { useEffect, useState } from 'react';
import { aiStatus, type AskThink, type ContextK } from '@cache/core';

export type ChatSettings = { model: string; contextK: ContextK; think: 'off' | 'low' | 'high' };

const FALLBACK: ChatSettings = { model: '', contextK: 8, think: 'off' };

let known: ChatSettings | null = null;
let loading: Promise<ChatSettings> | null = null;
const mounted = new Set<(s: ChatSettings) => void>();
/** Bumped by every invalidate: a read that began before it may not write or notify. */
let generation = 0;

/** The server's defaults changed (Make default, Settings → AI): read them again, for chats not yet edited. */
export function invalidateDefaults(): void {
  const mine = ++generation;
  known = null;
  loading = null;
  void loadDefaults().then((s) => mine === generation && mounted.forEach((set) => set(s)));
}

/** For tests. */
export const knownDefaults = (): ChatSettings | null => known;

/** The server's default model and context, read once; an offline server leaves the fallback. */
export function loadDefaults(): Promise<ChatSettings> {
  const mine = generation;
  loading ??= aiStatus().then(
    ({ settings }) => {
      const read: ChatSettings = {
        model: settings.chatModel,
        contextK: settings.contextK,
        think: 'off',
      };
      if (mine === generation) known = read;
      return read;
    },
    () => {
      if (mine === generation) loading = null;
      return FALLBACK;
    },
  );
  return loading;
}

export function useDefaultChatSettings(): ChatSettings {
  const [value, setValue] = useState<ChatSettings>(known ?? FALLBACK);
  useEffect(() => {
    let live = true;
    const mine = generation;
    void loadDefaults().then((s) => live && mine === generation && setValue(s));
    mounted.add(setValue);
    return () => {
      live = false;
      mounted.delete(setValue);
    };
  }, []);
  return value;
}

interface Seed {
  model?: string | null;
  contextK?: ContextK | null;
  think?: AskThink | null;
}

/**
 * This chat's model, context and reasoning: what it was started with, else the server's defaults,
 * until the person changes them with the chip. The change applies to the next question.
 */
export function useChatSettings(seed?: Seed): [ChatSettings, (v: ChatSettings) => void] {
  const defaults = useDefaultChatSettings();
  const [edited, setEdited] = useState<ChatSettings | null>(null);
  const value: ChatSettings = edited ?? {
    model: seed?.model ?? defaults.model,
    contextK: seed?.contextK ?? defaults.contextK,
    think: seed?.think ?? defaults.think,
  };
  return [value, setEdited];
}
