import { useEffect, useRef } from 'react';

/** What an Ask is about: a doc, or text selected in a note or doc. */
export type AskContext = { kind: 'doc'; id: string; title: string } | { text: string };

/**
 * Small bus between the shell (keys, menus, palette) and the screens.
 * The shell only announces what the user asked for; the screen that owns it listens.
 */
export type AppEvent =
  | { type: 'new-note' }
  | { type: 'new-doc' }
  | { type: 'new-folder' }
  | { type: 'focus' }
  | { type: 'lock' }
  | { type: 'escape' }
  | { type: 'open-note'; id: string }
  | { type: 'open-doc'; id: string }
  | { type: 'ask'; query?: string; about?: AskContext }
  | { type: 'paste-note' }
  | { type: 'checklist' }
  | { type: 'link-note' };

type Handler = (event: AppEvent) => void;
const handlers = new Set<Handler>();

export function emitAppEvent(event: AppEvent): void {
  handlers.forEach((handler) => handler(event));
}

export function onAppEvent(handler: Handler): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

export function useAppEvent<T extends AppEvent['type']>(
  type: T,
  handler: (event: Extract<AppEvent, { type: T }>) => void,
): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(
    () =>
      onAppEvent((event) => {
        if (event.type === type) latest.current(event as Extract<AppEvent, { type: T }>);
      }),
    [type],
  );
}
