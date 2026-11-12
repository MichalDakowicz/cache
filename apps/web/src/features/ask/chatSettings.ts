import { useEffect, useState } from 'react';
import { aiStatus, type AskThink, type ContextK } from '@cache/core';

export type ChatSettings = {
  model: string;
  contextK: ContextK;
  think: 'off' | 'low' | 'high';
  /** Research may search the web in this chat. */
  web: boolean;
};

const FALLBACK: ChatSettings = { model: '', contextK: 8, think: 'off', web: false };

let known: ChatSettings | null = null;
/** SearXNG is set up and answered; the web switch is dimmed otherwise. */
let webReady = false;
const readyListeners = new Set<() => void>();
let loading: Promise<ChatSettings> | null = null;
const mounted = new Set<(s: ChatSettings) => void>();
/** Bumped by every invalidate: a read that began before it may not write or notify. */
let generation = 0;

/** The server's defaults changed (Make default, Settings → AI): read them again, for chats not yet edited. */
export function invalidateDefaults(): void {
  const mine = ++generation;
  known = null;
  loading = null;
  void loadDefaults().then((s) => {
    if (mine !== generation) return;
    mounted.forEach((set) => set(s));
    readyListeners.forEach((tell) => tell());
  });
}

/** For tests. */
export const knownDefaults = (): ChatSettings | null => known;

/** The server's default model and context, read once; an offline server leaves the fallback. */
export function loadDefaults(): Promise<ChatSettings> {
  const mine = generation;
  loading ??= aiStatus().then(
    ({ settings, web }) => {
      const read: ChatSettings = {
        model: settings.chatModel,
        contextK: settings.contextK,
        think: 'off',
        web: web.enabled,
      };
      if (mine === generation) {
        known = read;
        webReady = web.address !== null && web.reachable;
      }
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

/** Whether the web switch can be used: the server has a SearXNG and it answers. */
export function useWebReady(): boolean {
  const [ready, setReady] = useState(webReady);
  useEffect(() => {
    let live = true;
    const sync = () => live && setReady(webReady);
    void loadDefaults().then(sync);
    readyListeners.add(sync);
    return () => {
      live = false;
      readyListeners.delete(sync);
    };
  }, []);
  return ready;
}

interface Seed {
  model?: string | null;
  contextK?: ContextK | null;
  think?: AskThink | null;
  web?: boolean | null;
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
    web: seed?.web ?? defaults.web,
  };
  return [value, setEdited];
}
