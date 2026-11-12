import { useEffect, useState } from 'react';
import { aiStatus, setChatWeb, type AskThink, type ContextK } from '@cache/core';

export type ChatSettings = {
  model: string;
  contextK: ContextK;
  think: 'off' | 'low' | 'high';
  /** Research may search the web in this chat. */
  web: boolean;
};

const FALLBACK: ChatSettings = { model: '', contextK: 8, think: 'off', web: false };

let known: ChatSettings | null = null;
/** SearXNG is set up and answered, or the switch is on (so it can be turned off); dimmed otherwise. */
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
  // an older function deploy has no `web` part: the web default is then off, not an error
  loading ??= aiStatus()
    .then(({ settings, web }) => {
      const enabled = web?.enabled === true;
      const read: ChatSettings = {
        model: settings.chatModel,
        contextK: settings.contextK,
        think: 'off',
        web: enabled,
      };
      if (mine === generation) {
        known = read;
        webReady = enabled || (web?.address != null && web.reachable === true);
      }
      return read;
    })
    .catch(() => {
      if (mine === generation) loading = null;
      return FALLBACK;
    });
  return loading;
}

/** Per chat: the write in flight (or none) and the latest value waiting behind it. */
const webWrites = new Map<string, { latest: boolean }>();

/** One write per chat at a time, so they land in order; only the latest waiting value is sent. */
function saveWeb(chatId: string, web: boolean): void {
  const slot = webWrites.get(chatId);
  if (slot) {
    slot.latest = web;
    return;
  }
  const mine = { latest: web };
  webWrites.set(chatId, mine);
  const next = (value: boolean): void => {
    void setChatWeb(chatId, value)
      .catch(() => undefined)
      .then(() => {
        if (mine.latest === value) return void webWrites.delete(chatId);
        next(mine.latest);
      });
  };
  next(web);
}

/** The chip changed in a chat (open or still loading): its Web access choice is kept with that chat. */
export function chatSettingsChanged(
  chatId: string | null,
  before: ChatSettings,
  after: ChatSettings,
): void {
  if (chatId && before.web !== after.web) saveWeb(chatId, after.web);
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

/** A chat with web on can always switch it off, even when the server has no SearXNG now. */
export const webSwitchDisabled = (ready: boolean, on: boolean): boolean => !ready && !on;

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
