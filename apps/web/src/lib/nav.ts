import { useSyncExternalStore } from 'react';
import {
  canBack,
  canForward,
  closeStep,
  current,
  pushed,
  replaced,
  restoredLog,
  startLog,
  type NavLog,
} from './navLog';
import { DEFAULT_SECTION, LIST_HASH, openHash, routeHash, type OpenTarget } from './route';

const KEY = 'cache.nav';
const listeners = new Set<() => void>();
let log: NavLog | null = null;

const here = () => location.hash || routeHash(DEFAULT_SECTION);
const indexOf = () => (history.state as { nav?: unknown } | null)?.nav;

function set(next: NavLog) {
  log = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage blocked: the buttons just start fresh after a reload
  }
  listeners.forEach((l) => l());
}

function stamp(next: NavLog, mode: 'push' | 'replace') {
  const state = { nav: next.i };
  if (mode === 'push') history.pushState(state, '', current(next));
  else history.replaceState(state, '', current(next));
  set(next);
}

function read(): NavLog {
  if (log) return log;
  let stored: unknown = null;
  try {
    stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    // unreadable: start over from this page
  }
  log = restoredLog(stored, indexOf(), here()) ?? startLog(here());
  history.replaceState({ nav: log.i }, '', current(log));
  return log;
}

function onPop() {
  const now = read();
  const index = indexOf();
  if (typeof index === 'number' && now.stack[index] === here()) set({ ...now, i: index });
  // an address typed by hand has no index: it counts as a new step
  else stamp(pushed(now, here()), 'replace');
}

if (typeof window !== 'undefined') window.addEventListener('popstate', onPop);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const currentHash = (): string => current(read());

/** Go to a new place; the same place again does nothing. */
export function navigate(hash: string): void {
  const now = read();
  if (current(now) !== hash) stamp(pushed(now, hash), 'push');
}

/** Go to a new place in place of the current step (no new history entry, so Back skips it). */
export function replaceHash(hash: string): void {
  const now = read();
  if (current(now) !== hash) stamp(replaced(now, hash), 'replace');
}

export const openInList = (kind: OpenTarget['kind'], id: string): void =>
  navigate(openHash(kind, id));

/** See `closeStep`: for the user closing, or for what was open turning out to be gone. */
export function closeOpen(kind: OpenTarget['kind']): void {
  const now = read();
  const step = closeStep(now, kind);
  if (step === 'back') history.back();
  else if (step === 'replace') stamp(replaced(now, LIST_HASH), 'replace');
}

export function goBack(): void {
  if (canBack(read())) history.back();
}

export function goForward(): void {
  if (canForward(read())) history.forward();
}

export function useNavLog(): NavLog {
  return useSyncExternalStore(subscribe, read);
}

export function useHistoryButtons() {
  const now = useNavLog();
  return { canBack: canBack(now), canForward: canForward(now) };
}
