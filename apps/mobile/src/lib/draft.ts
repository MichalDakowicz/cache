import type { Base } from './noteRows';

const VERSION = 2;

/** The unsaved text of an open note and the server version it was typed on (null: unknown). */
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

/** A stored draft; null when it is not one this app wrote (nothing is guessed from it). */
export function decodeDraft(raw: string): Draft | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { v, body, base } = parsed as Record<string, unknown>;
    if (v !== VERSION || typeof body !== 'string') return null;
    if (base === null) return { body, base: null };
    if (isBase(base)) return { body, base: { updatedAt: base.updatedAt, body: base.body } };
  } catch {
    // not JSON: not ours
  }
  return null;
}

/** What the capture bar held: its title, text and pin. */
export interface CaptureDraft {
  title: string;
  body: string;
  pinned: boolean;
}

export const encodeCapture = (draft: CaptureDraft): string =>
  JSON.stringify({ v: VERSION, ...draft });

export function decodeCapture(raw: string): CaptureDraft | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { v, title, body, pinned } = parsed as Record<string, unknown>;
    if (v !== VERSION || typeof title !== 'string' || typeof body !== 'string') return null;
    return { title, body, pinned: pinned === true };
  } catch {
    return null;
  }
}
