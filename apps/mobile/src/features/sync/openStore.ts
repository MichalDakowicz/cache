import { createMemoryStore, type LocalStore } from '@cache/core';

/**
 * The phone's copy of notes and docs. This is the one place that picks the store: for now it
 * lives in memory (nothing survives the app closing); the offline unit puts SQLite here.
 */
export async function openStore(): Promise<LocalStore> {
  return createMemoryStore();
}
