import type { Base } from '../sync/writes';

export type DraftKind = 'note' | 'doc';

const PREFIX = 'cache-draft:';
const VERSION = 2;
const key = (kind: DraftKind, id: string) => `${PREFIX}${kind}:${id}`;

/** The unsaved text and the server version it was typed on (null: unknown, see `decodeDraft`). */
export interface Draft {
  body: string;
  base: Base | null;
}

export const encodeDraft = (body: string, base: Base | null): string =>
  JSON.stringify({ v: VERSION, body, base });

const isBase = (v: unknown): v is Base =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as Base).updatedAt === 'string' &&
  typeof (v as Base).body === 'string';

/**
 * A stored draft. Drafts written before bases were kept are the bare text: they come back with a
 * null base, so the engine judges them by its own last save or snapshot. That legacy case cannot be
 * fully protected against overwriting a newer edit from another device.
 */
export function decodeDraft(raw: string): Draft {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      const { v, body, base } = parsed as Record<string, unknown>;
      if (v === VERSION && typeof body === 'string') {
        if (base === null) return { body, base: null };
        if (isBase(base)) return { body, base: { updatedAt: base.updatedAt, body: base.body } };
      }
    }
  } catch {
    // not JSON: a plain text draft
  }
  return { body: raw, base: null };
}

/**
 * The text of a note or doc that is not on the server yet, kept in this browser so a reload,
 * a crash or a page that closes mid-request cannot lose it. Notes and docs are not secrets;
 * nothing from the vault or the envs may ever go through here.
 */
export function readDraft(kind: DraftKind, id: string): Draft | null {
  try {
    const raw = localStorage.getItem(key(kind, id));
    return raw === null ? null : decodeDraft(raw);
  } catch {
    return null;
  }
}

/** `base` is what the text was typed on: restoring it later must not save over a newer version. */
export function writeDraft(kind: DraftKind, id: string, body: string, base: Base | null): void {
  try {
    localStorage.setItem(key(kind, id), encodeDraft(body, base));
  } catch {
    // storage full or blocked: the in-memory copy still retries
  }
}

export function clearDraft(kind: DraftKind, id: string): void {
  try {
    localStorage.removeItem(key(kind, id));
  } catch {
    // nothing to clear
  }
}

/** Removes every saved draft: this device is being left, and the next person must not read them. */
export function clearAllDrafts(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // storage blocked: nothing was written either
  }
}
