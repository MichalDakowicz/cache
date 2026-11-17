import { createStore } from '../../lib/store';
import { onForget } from '../sync/forgetHooks';

/** A card's rectangle in the window: where an open note grows from and shrinks back to. */
export interface Origin {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Nav {
  /** The note shown full screen. */
  openId: string | null;
  from: Origin | null;
  /** The capture bar is open (its sheet is showing). */
  capturing: boolean;
  /** Counts asks for a new note from elsewhere (search): the capture bar opens on each. */
  newNote: number;
}

export const nav = createStore<Nav>({ openId: null, from: null, capturing: false, newNote: 0 });

export const openNote = (id: string, from: Origin | null = null): void =>
  nav.set({ openId: id, from });

export const closeNote = (): void => nav.set({ openId: null });

export const setCapturing = (capturing: boolean): void => nav.set({ capturing });

interface Menus {
  /** The ⋯ menu of an open note (bottom sheet). */
  sheet: string | null;
  /** The long-press menu of a card, grown from the finger. */
  popover: { id: string; from: Origin; at: { x: number; y: number } } | null;
  /** The note being given a tag, and the rectangle of what opened the popover (it grows from there). */
  tag: { id: string; from: Origin | null } | null;
}

export const menus = createStore<Menus>({ sheet: null, popover: null, tag: null });

/**
 * What the open note's editor offers the menus: its text as typed now (saved or not), a way to
 * put new text into it, and to save before something else acts on the note.
 */
export interface EditorBridge {
  id: string;
  read: () => string;
  flush: () => Promise<void>;
  apply: (body: string) => void;
}

let bridge: EditorBridge | null = null;
export const setEditorBridge = (next: EditorBridge | null): void => {
  bridge = next;
};
export const bridgeFor = (id: string): EditorBridge | null => (bridge?.id === id ? bridge : null);

onForget(() => {
  nav.set({ openId: null, from: null, capturing: false, newNote: 0 });
  menus.set({ sheet: null, popover: null, tag: null });
  bridge = null;
});

export const askNewNote = (): void => nav.set({ newNote: nav.get().newNote + 1 });
