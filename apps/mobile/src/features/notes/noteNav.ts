import { createStore } from '../../lib/store';
import { onForget } from '../sync/forgetHooks';

/** A card's rectangle in the window: where an open note or doc grows from and shrinks back to. */
export interface Origin {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What doc is shown full screen: an existing one by id, or a new unsaved one with an initial body. */
export type OpenDoc =
  | { kind: 'existing'; id: string; from: Origin | null }
  | { kind: 'new'; key: number; initialBody: string; from: Origin | null };

interface Nav {
  /** The note shown full screen. */
  openId: string | null;
  from: Origin | null;
  /** The doc shown full screen. */
  openDoc: OpenDoc | null;
  /** The capture bar is open (its sheet is showing). */
  capturing: boolean;
  /** Counts asks for a new note from elsewhere (search): the capture bar opens on each. */
  newNote: number;
}

const INITIAL_NAV: Nav = {
  openId: null,
  from: null,
  openDoc: null,
  capturing: false,
  newNote: 0,
};

let nextNewDoc = 0;

export const nav = createStore<Nav>(INITIAL_NAV);

export const openNote = (id: string, from: Origin | null = null): void =>
  nav.set({ openId: id, from, openDoc: null });

export const closeNote = (): void => nav.set({ openId: null });

export const openDoc = (id: string, from: Origin | null = null): void =>
  nav.set({ openDoc: { kind: 'existing', id, from }, openId: null });

export const newDoc = (initialBody = '# ', from: Origin | null = null): void => {
  nextNewDoc += 1;
  nav.set({ openDoc: { kind: 'new', key: nextNewDoc, initialBody, from }, openId: null });
};

/** Once a new doc has been saved and has an id, bind the open route to that id without remounting. */
export const bindOpenDoc = (id: string): void => {
  const current = nav.get().openDoc;
  if (current?.kind === 'new') nav.set({ openDoc: { kind: 'existing', id, from: current.from } });
};

export const closeDoc = (): void => nav.set({ openDoc: null });

export const setCapturing = (capturing: boolean): void => nav.set({ capturing });

interface Menus {
  /** The ⋯ menu of an open note (bottom sheet). */
  sheet: string | null;
  /** The long-press menu of a note card, grown from the finger. */
  popover: { id: string; from: Origin; at: { x: number; y: number } } | null;
  /** The note being given a tag, and the rectangle of what opened the popover (it grows from there). */
  tag: { id: string; from: Origin | null } | null;
  /** The ⋯ menu of an open doc (bottom sheet). */
  docSheet: string | null;
  /** The long-press menu of a doc card, grown from the finger. */
  docPopover: { id: string; from: Origin; at: { x: number; y: number } } | null;
}

const INITIAL_MENUS: Menus = {
  sheet: null,
  popover: null,
  tag: null,
  docSheet: null,
  docPopover: null,
};

export const menus = createStore<Menus>(INITIAL_MENUS);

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

/** What the open doc's editor offers the menus: live unsaved text and a flush before leaving. */
export interface DocEditorBridge {
  id: string;
  read: () => string;
  flush: () => Promise<void>;
}

let docBridge: DocEditorBridge | null = null;
export const setDocBridge = (next: DocEditorBridge | null): void => {
  docBridge = next;
};
export const docBridgeFor = (id: string): DocEditorBridge | null =>
  docBridge?.id === id ? docBridge : null;

onForget(() => {
  nav.set(INITIAL_NAV);
  menus.set(INITIAL_MENUS);
  bridge = null;
  docBridge = null;
});

export const askNewNote = (): void => nav.set({ newNote: nav.get().newNote + 1 });
