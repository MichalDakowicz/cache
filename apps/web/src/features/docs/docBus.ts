type Handler = (id: string) => void;
const handlers = new Set<Handler>();

/** A doc was deleted for good (undoing "make it a doc"); an open editor on it closes. */
export function emitDocGone(id: string): void {
  handlers.forEach((handler) => handler(id));
}

export function onDocGone(handler: Handler): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

interface OpenDoc {
  id: () => string | null;
  flush: () => Promise<unknown>;
}
const open = new Set<OpenDoc>();

/** An open editor tells the bus how to save its pending text, so a move can wait for it. */
export function registerOpenDoc(doc: OpenDoc): () => void {
  open.add(doc);
  return () => {
    open.delete(doc);
  };
}

/** Saves what an editor on this doc has not saved yet. */
export async function flushOpenDoc(id: string): Promise<void> {
  await Promise.all([...open].filter((d) => d.id() === id).map((d) => d.flush()));
}
