import type { AiSettings, AiStatus, ContextK } from '@cache/core';

const count = (n: number): string => n.toLocaleString('en-US');

export const ollamaLabel = (reachable: boolean): string =>
  reachable ? 'Running' : 'Not reachable';

/** The sizes the board offers; 4k stays out of the list and only shows when it is what is set. */
const CONTEXT_CHOICES: readonly ContextK[] = [8, 16, 32, 128];

export const contextLabel = (k: ContextK): string => `${k}k`;

/** A length of 0 or none is "unknown": every drawn size is offered. */
export function contextOptions(selected: ContextK, modelContext: number | undefined): ContextK[] {
  const known = modelContext !== undefined && modelContext > 0;
  const fits = CONTEXT_CHOICES.filter((k) => !known || k * 1024 <= modelContext);
  return [...new Set([...fits, selected])].sort((a, b) => a - b);
}

/** The installed names, with the stored one first when Ollama no longer lists it (or is away). */
export function withCurrent(names: string[], current: string): string[] {
  return names.includes(current) ? names : [current, ...names];
}

/**
 * "412 notes indexed · up to date"; "Indexing · 120 of 412" only while this browser's loop runs;
 * otherwise "409 notes indexed · 3 waiting".
 */
export function searchHint(
  indexing: boolean,
  { total, indexed, waiting }: AiStatus['index'],
): string {
  const done = `${count(indexed)} ${indexed === 1 ? 'note' : 'notes'} indexed`;
  if (waiting === 0) return `${done} · up to date`;
  return indexing
    ? `Indexing · ${count(indexed)} of ${count(total)}`
    : `${done} · ${count(waiting)} waiting`;
}

/** The settings with every change still being saved laid over them. */
export function withPending(settings: AiSettings, pending: Partial<AiSettings>): AiSettings {
  return { ...settings, ...pending };
}

/**
 * What is still pending once the save of `patch` has ended (either way): its fields go, unless a
 * newer change to the same field has replaced them, which has a save of its own to wait for.
 */
export function settlePending(
  pending: Partial<AiSettings>,
  patch: Partial<AiSettings>,
): Partial<AiSettings> {
  const next = { ...pending } as Record<string, unknown>;
  for (const key of Object.keys(patch) as (keyof AiSettings)[]) {
    if (pending[key] === patch[key]) delete next[key];
  }
  return next as Partial<AiSettings>;
}

/**
 * The Web access row shows while SearXNG is set up, or while the switch is on (so it can still be
 * turned off after the address was removed from the server).
 */
export function showWebRow(
  web: AiStatus['web'] | undefined,
  enabled: boolean | undefined,
): boolean {
  return web?.address != null || enabled === true;
}
