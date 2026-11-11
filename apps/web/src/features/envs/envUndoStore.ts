/**
 * Plaintext the envs page keeps for a moment after the screen that held it has moved on: what an
 * Undo needs to put a key back, and a .env picked in Settings that waits for a project name. All
 * of it goes when secrets lock (`dropEnvHeld`).
 */
const HOLD_MS = 12_000;
let slot: { token: number; value: unknown } | null = null;
let counter = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
export interface PendingImport {
  /** the project name to propose; empty when the file name says nothing */
  name: string;
  /** the file's own name, kept for the file it becomes */
  fileName: string;
  text: string;
}
let pending: PendingImport | null = null;

/** One slot, because there is one toast: it is gone when taken, when the toast is long over, and on lock. */
export function holdUndo(value: unknown): number {
  clearTimeout(timer);
  const token = ++counter;
  slot = { token, value };
  timer = setTimeout(dropEnvUndo, HOLD_MS);
  return token;
}

/** The held value, once; undefined when it was replaced, expired or dropped. */
export function takeUndo<T>(token: number): T | undefined {
  if (slot?.token !== token) return undefined;
  const { value } = slot;
  dropEnvUndo();
  return value as T;
}

export function dropEnvUndo(): void {
  clearTimeout(timer);
  slot = null;
}

export const holdImport = (name: string, fileName: string, text: string): void => {
  pending = { name, fileName, text };
};
export const pendingImport = (): PendingImport | null => pending;
export const clearImport = (): void => {
  pending = null;
};

/** Secrets locked: nothing stays behind. */
export function dropEnvHeld(): void {
  dropEnvUndo();
  clearImport();
}
