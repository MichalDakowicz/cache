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
