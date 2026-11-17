import { createAiIndexing, type SyncEngine } from '@cache/core';
import { onAppState } from '../../native/appState';
import { isOnline, onConnectivity } from '../../native/network';
import { isOpen, onEnterOpen, onLeaveOpen } from '../lock/lockStore';

const ready = (): boolean => isOpen() && isOnline();

/** The engine of the sync run that is on: rows are read through it when the embed is due, not when it was queued. */
let current: SyncEngine | null = null;

const indexing = createAiIndexing({
  ready,
  isOpen,
  readRow: async (table, id) => (current ? current.row(table, id) : null),
  onEnterOpen,
  onLeaveOpen,
  onWake: (wake) => {
    const stops = [
      onConnectivity((online) => online && wake()),
      onAppState((active) => active && wake()),
    ];
    return () => stops.forEach((stop) => stop());
  },
});

/**
 * The indexing that follows this phone's sync, as the web's does: a saved row is embedded about
 * ten seconds after the server confirmed it (never one kept out of AI), and a catch-up pass runs
 * when Cache opens, the app comes to the front or the phone is back online. One indexer lives for
 * the app run; each sync run starts it and the returned function stops it.
 */
export const startAiIndexing = (engine: SyncEngine): (() => void) => {
  current = engine;
  const stop = indexing.start();
  return () => {
    stop();
    if (current === engine) current = null;
  };
};
