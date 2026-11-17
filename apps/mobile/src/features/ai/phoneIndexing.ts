import { createAiIndexing, type SyncEngine } from '@cache/core';
import { onAppState } from '../../native/appState';
import { isOnline, onConnectivity } from '../../native/network';
import { isOpen, onEnterOpen, onLeaveOpen } from '../lock/lockStore';

const ready = (): boolean => isOpen() && isOnline();

/**
 * The indexing that follows this phone's sync, as the web's does: a saved row is embedded about
 * ten seconds after the server confirmed it (never one kept out of AI), and a catch-up pass runs
 * when Cache opens, the app comes to the front or the phone is back online. Returns what stops it.
 */
export const startAiIndexing = (engine: SyncEngine): (() => void) =>
  createAiIndexing({
    ready,
    isOpen,
    readRow: (table, id) => engine.row(table, id),
    onEnterOpen,
    onLeaveOpen,
    onWake: (wake) => {
      const stops = [
        onConnectivity((online) => online && wake()),
        onAppState((active) => active && wake()),
      ];
      return () => stops.forEach((stop) => stop());
    },
  }).start();
