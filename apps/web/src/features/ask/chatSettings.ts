import { useEffect, useState } from 'react';
import { aiStatus, type AskThink, type ContextK } from '@cache/core';
import { saveTools, saveWeb } from './chatWrites';
import { loadServers } from './toolServers';

export type ChatSettings = {
  model: string;
  contextK: ContextK;
  think: 'off' | 'low' | 'high';
  /** Research may search the web in this chat. */
  web: boolean;
  /** Ids of the MCP servers switched on in this chat. */
  tools: string[];
  /** The model picked for this chat while answering on this computer; the device's choice otherwise. */
  localModel?: string;
};

const FALLBACK: ChatSettings = { model: '', contextK: 8, think: 'off', web: false, tools: [] };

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
    .then(async ({ settings, web }) => {
      const servers = await loadServers();
      const enabled = web?.enabled === true;
      const read: ChatSettings = {
        model: settings.chatModel,
        contextK: settings.contextK,
        think: 'off',
        web: enabled,
        tools: servers.filter((s) => s.onDefault).map((s) => s.id),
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

const sameIds = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/** The chip changed in a chat (open or still loading): its Web access choice is kept with that chat. */
export function chatSettingsChanged(
  chatId: string | null,
  before: ChatSettings,
  after: ChatSettings,
): void {
  if (!chatId) return;
  if (before.web !== after.web) saveWeb(chatId, after.web);
  if (!sameIds(before.tools, after.tools)) saveTools(chatId, after.tools);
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
  tools?: string[] | null;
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
    tools: seed?.tools ?? defaults.tools,
  };
  return [value, setEdited];
}
