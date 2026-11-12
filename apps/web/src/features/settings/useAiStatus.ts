import { useCallback, useEffect, useRef, useState } from 'react';
import { aiSaveSettings, aiStatus, type AiSettings, type AiStatus } from '@cache/core';
import { invalidateDefaults } from '../ask/chatSettings';
import { startCatchup } from '../ai/aiIndexing';
import { indexLockHeld } from '../ai/catchupLoop';
import { useIndexing } from '../ai/indexingState';
import { useSyncStatus } from '../sync/useSyncStatus';
import { settlePending, withPending } from './aiText';

const REFRESH_WHILE_INDEXING_MS = 4000;

export interface AiState {
  /** null until the server has answered once. */
  status: AiStatus | null;
  /** The server could not tell us anything (offline, function missing): shown as not reachable. */
  failed: boolean;
  /** Ollama cannot be used right now: this device is offline, or the server cannot reach it. */
  away: boolean;
  /** A catch-up loop is embedding right now, in this tab or another tab of this browser. */
  indexing: boolean;
  save: (patch: Partial<AiSettings>) => Promise<void>;
}

/**
 * Settings → AI: the server's view of Ollama, models and the index. Reads once on mount and again
 * when a loop ends, every few seconds while one runs; starts a loop once per mount when rows wait
 * and Ollama is up; saves a changed setting optimistically: a change stays laid over every answer
 * until its own save ends, and a failed save simply stops covering the server's value.
 */
export function useAiStatus(): AiState {
  const offline = useSyncStatus().status.offline;
  const here = useIndexing();
  const [elsewhere, setElsewhere] = useState(false);
  const indexing = here || elsewhere;
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const live = useRef(true);
  const started = useRef(false);
  const wasIndexing = useRef(false);
  const confirmed = useRef<AiSettings | null>(null);
  const pending = useRef<Partial<AiSettings>>({});

  const show = useCallback((settings: AiSettings) => {
    confirmed.current = settings;
    const shown = withPending(settings, pending.current);
    setStatus((s) => (s ? { ...s, settings: shown } : s));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await aiStatus();
      const held = await indexLockHeld(
        typeof navigator === 'undefined' ? undefined : navigator.locks,
      );
      if (!live.current) return;
      confirmed.current = next.settings;
      setStatus({ ...next, settings: withPending(next.settings, pending.current) });
      setElsewhere(held);
      setFailed(false);
    } catch {
      if (live.current) setFailed(true);
    }
  }, []);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    if (!offline) void refresh();
  }, [offline, refresh]);

  useEffect(() => {
    if (wasIndexing.current && !indexing && !offline) void refresh();
    wasIndexing.current = indexing;
  }, [indexing, offline, refresh]);

  useEffect(() => {
    if (!indexing) return;
    const timer = setInterval(() => void refresh(), REFRESH_WHILE_INDEXING_MS);
    return () => clearInterval(timer);
  }, [indexing, refresh]);

  const mustIndex = !offline && status?.reachable === true && status.index.waiting > 0;
  useEffect(() => {
    if (!mustIndex || started.current) return;
    started.current = true;
    void startCatchup();
  }, [mustIndex]);

  const save = useCallback(
    async (patch: Partial<AiSettings>) => {
      pending.current = { ...pending.current, ...patch };
      setStatus((s) => (s ? { ...s, settings: withPending(s.settings, pending.current) } : s));
      let saved: AiSettings | null = null;
      try {
        saved = await aiSaveSettings(patch);
      } catch {
        saved = null;
      }
      if (saved) invalidateDefaults();
      pending.current = settlePending(pending.current, patch);
      const base = saved ?? confirmed.current;
      if (live.current && base) show(base);
      if (saved && patch.searchModel !== undefined) {
        await refresh();
        void startCatchup();
      }
    },
    [refresh, show],
  );

  const away = offline || failed || status?.reachable === false;
  return { status, failed: failed || (offline && status === null), away, indexing, save };
}
