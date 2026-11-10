const KEY = 'cache.notes.resume';

/** Where this device left off: the open note, how far its body is scrolled, the caret in it. */
export interface Resume {
  id: string;
  scroll: number;
  row: number;
  offset: number;
}

export function readResume(): Resume | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Resume> | null;
    if (!value || typeof value.id !== 'string') return null;
    return {
      id: value.id,
      scroll: Number(value.scroll) || 0,
      row: Number(value.row) || 0,
      offset: Number(value.offset) || 0,
    };
  } catch {
    return null;
  }
}

export function saveResume(value: Resume): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // storage blocked: the sheet just won't reopen next time
  }
}

export function clearResume(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}
