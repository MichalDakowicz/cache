import { createFileImageBlobs, type FileOps } from '../../lib/fileImageBlobs';
import { createStore } from '../../lib/store';
import type { ShareDraftStored } from '../../lib/shareDraft';
import { createStagedImages, holdStaged, releaseStaged } from '../images/stagedImages';
import type { PickedImage } from '../images/types';
import type { SharePayload } from '../../../modules/share-in';
import { createShareController, type Refusal, type ShareDeps } from './shareController';

// ids are unique across controllers, as random ones are
let ids = 0;

export function fakeFs(): FileOps & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    read: async (p) => files.get(p) ?? null,
    write: async (p, b) => void files.set(p, b),
    exists: async (p) => files.has(p),
    remove: async (p) => {
      for (const k of [...files.keys()]) if (k === p || k.startsWith(`${p}/`)) files.delete(k);
    },
    list: async (p) => {
      const base = p ? `${p}/` : '';
      const under = [...files.keys()].filter((k) => k.startsWith(base));
      return [...new Set(under.map((k) => k.slice(base.length).split('/')[0]!))];
    },
  };
}

/** The encrypted draft store, outliving a controller as it outlives the process. */
export const draftStore = () => {
  let kept: ShareDraftStored | null = null;
  return {
    read: () => kept && (JSON.parse(JSON.stringify(kept)) as ShareDraftStored),
    write: (d: ShareDraftStored) => void (kept = JSON.parse(JSON.stringify(d)) as ShareDraftStored),
  };
};

/** Addresses name what the copy gives: `ok…`, `big`, `gone` (unreadable), `text` (not a picture). */
export function setup(over: Partial<ShareDeps> = {}, fs = fakeFs()) {
  const staged = createStagedImages(createFileImageBlobs(fs));
  const copies = new Set<string>();
  const notes: { id: string; body: string }[] = [];
  const said: Refusal[] = [];
  const closed: Refusal[] = [];
  const handed: string[][] = [];
  let signedIn = true;
  const finished = { count: 0 };
  // the session and lock stores, as the controller reads them
  const gate = createStore({ open: true });
  const draft = over.draft ?? draftStore();
  const card = createShareController({
    newId: () => `0f8e1c2a-0000-4000-8000-${String((ids += 1)).padStart(12, '0')}`,
    finish: () => void (finished.count += 1),
    noteExists: async () => false,
    hold: holdStaged,
    release: releaseStaged,
    copy: async (address) => {
      if (address === 'gone') return null;
      if (address === 'big') return { tooBig: true };
      copies.add(address);
      return { uri: address, size: 3, name: address };
    },
    typeOf: (uri) => (uri.startsWith('ok') ? 'image/jpeg' : ''),
    prepare: async (src: PickedImage, refused) => {
      if (!src.mimeType) {
        copies.delete(src.uri);
        refused('unsupported');
        return null;
      }
      const bytes = new TextEncoder().encode(src.uri);
      const display = {
        bytes,
        mime: 'image/webp',
        originalMime: 'image/jpeg',
        width: 4,
        height: 3,
      };
      return { src, display, at: 0 };
    },
    read: async () => new Uint8Array([1]),
    put: staged.put,
    discard: staged.discard,
    preview: () => undefined,
    dropPreview: () => undefined,
    deleteFile: (uri) => void copies.delete(uri),
    session: () => () => signedIn,
    say: (why) => said.push(why),
    close: (why) => closed.push(why),
    createNote: async (body, id) => void notes.push({ id, body }),
    handOver: async (_, records) => {
      handed.push(records.map((r) => r.originalName!));
      for (const r of records) await staged.discard(r.id);
    },
    saveFailed: () => undefined,
    seen: () => gate.get().open,
    watch: (changed) => void gate.subscribe(changed),
    ...over,
    draft,
  });
  return {
    card,
    lock: () => gate.set({ open: false }),
    unlock: () => gate.set({ open: true }),
    fs,
    staged,
    copies,
    notes,
    said,
    closed,
    handed,
    draft,
    finished,
    signOut: () => (signedIn = false),
  };
}

export const settle = () => new Promise((r) => setTimeout(r, 0));
export const line = (id: string) => `![](cache-image:${id} "header")`;
export const share = (
  uris: string[],
  text = '',
  more: Partial<SharePayload> = {},
): SharePayload => ({
  text,
  subject: '',
  uris,
  refused: false,
  token: 'w1',
  from: 'new',
  ...more,
});
export const launch = (uris: string[], text = '', more: Partial<SharePayload> = {}) =>
  share(uris, text, { from: 'launch', ...more });
export const replay = (uris: string[], text = '', more: Partial<SharePayload> = {}) =>
  share(uris, text, { from: 'replay', ...more });
