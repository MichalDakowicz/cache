export type DraftKind = 'note' | 'doc';

const PREFIX = 'cache-draft:';
const key = (kind: DraftKind, id: string) => `${PREFIX}${kind}:${id}`;

/**
 * The text of a note or doc that is not on the server yet, kept in this browser so a reload,
 * a crash or a page that closes mid-request cannot lose it. Notes and docs are not secrets;
 * nothing from the vault or the envs may ever go through here.
 */
export function readDraft(kind: DraftKind, id: string): string | null {
  try {
    return localStorage.getItem(key(kind, id));
  } catch {
    return null;
  }
}

export function writeDraft(kind: DraftKind, id: string, body: string): void {
  try {
    localStorage.setItem(key(kind, id), body);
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
