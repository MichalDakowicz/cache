import { MAX_INPUT_BYTES, type PendingImage } from '@cache/core';
import type { SharedCopy, SharePayload } from '../../../modules/share-in';
import { nextShare, shareBody, sharedText } from '../../lib/shareText';
import { createStore } from '../../lib/store';
import type { Prepared } from '../images/addImages';
import type { StagedPicture } from '../images/stagedImages';
import { stageBatch } from '../images/stageBatch';
import type { PickedImage } from '../images/types';

export type Refusal = 'too-big' | 'unsupported' | 'not-saved';

export interface ShareDeps {
  newId: () => string;
  /** Keeps a picture's files from a start's sweep while the card has it. */
  hold: (id: string) => void;
  release: (id: string) => void;
  copy: (address: string, maxBytes: number) => Promise<SharedCopy | null>;
  /** The type its bytes say it is, or ''. */
  typeOf: (uri: string) => string;
  prepare: (src: PickedImage, refused: (why: Refusal) => void) => Promise<Prepared | null>;
  read: (uri: string) => Promise<Uint8Array>;
  put: (pic: StagedPicture, note: string) => Promise<PendingImage>;
  discard: (id: string) => Promise<void>;
  preview: (id: string) => void;
  dropPreview: (id: string) => void;
  deleteFile: (uri: string) => void;
  /** A check that the sign-in it was taken in is still on. */
  session: () => () => boolean;
  say: (why: Refusal) => void;
  /** Says why and ends the share window: nothing usable came. */
  close: (why: Refusal) => void;
  /** Throws when the note could not be queued durably. */
  createNote: (body: string, id: string) => Promise<void>;
  handOver: (note: string, records: PendingImage[]) => Promise<void>;
  saveFailed: (e: unknown) => void;
}

/** One note-to-be: its text, and the pictures kept for it so far. */
interface Card {
  id: string;
  text: string;
  typed: boolean;
  pictures: PendingImage[];
  pending: number;
  refused: Refusal | null;
  queue: Promise<void>;
}

/**
 * What the share card holds and does, apart from React. Pictures are copied and kept one at a
 * time, only while the card may be seen; nothing is written while the lock is in front.
 */
export function createShareController(d: ShareDeps) {
  const view = createStore({
    text: '',
    pictures: [] as string[],
    busy: false,
    saving: false,
  });
  const fresh = (): Card => ({
    id: d.newId(),
    text: '',
    typed: false,
    pictures: [],
    pending: 0,
    refused: null,
    queue: Promise.resolve(),
  });
  let card = fresh();
  let saving = false;
  let open = false;
  const waiting = new Set<() => void>();

  const publish = () =>
    view.set({
      text: card.text,
      pictures: card.pictures.map((p) => p.id),
      busy: saving || card.pending > 0,
      saving,
    });
  const opened = () => (open ? Promise.resolve() : new Promise<void>((r) => void waiting.add(r)));
  const empty = (c: Card) => !c.pictures.length && !c.text.trim() && !c.pending;

  const drop = (id: string) => {
    d.dropPreview(id);
    void d
      .discard(id)
      .catch(() => undefined)
      .finally(() => d.release(id));
  };
  const discard = (c: Card) => {
    c.pictures.forEach((p) => drop(p.id));
    c.pictures = [];
  };

  /** One shared picture: copied, checked by its bytes, then kept like a capture bar picture. */
  async function take(c: Card, address: string): Promise<void> {
    const say = (why: Refusal) => {
      c.refused = why;
      d.say(why);
    };
    const live = d.session();
    const copy = await d.copy(address, MAX_INPUT_BYTES).catch(() => null);
    if (!copy) return say('unsupported');
    if ('tooBig' in copy) return say('too-big');
    if (c !== card || !live()) return d.deleteFile(copy.uri);
    const picked = { ...copy, mimeType: d.typeOf(copy.uri) };
    await stageBatch([picked], c.id, {
      live,
      current: () => card.id,
      newId: () => {
        const id = d.newId();
        d.hold(id);
        return id;
      },
      prepare: (src) => d.prepare(src, say),
      read: d.read,
      put: d.put,
      show: (id, record) => {
        d.preview(id);
        c.pictures.push(record);
        publish();
      },
      // its card was replaced or closed meanwhile
      late: (_, id) => drop(id),
      drop,
      fail: () => say('not-saved'),
      done: d.deleteFile,
    });
  }

  async function intake(c: Card, addresses: string[], refused: boolean): Promise<void> {
    for (const [at, address] of addresses.entries()) {
      await opened();
      if (c !== card) return;
      if (refused && at === 0) d.say('unsupported');
      try {
        await take(c, address);
      } finally {
        c.pending -= 1;
        publish();
      }
    }
    if (c === card && c.refused && empty(c)) d.close(c.refused);
  }

  return {
    view,
    arrive(payload: SharePayload) {
      const text = sharedText(payload);
      const { uris, refused } = payload;
      if (refused && !text && !uris.length) {
        if (!saving && empty(card)) d.close('unsupported');
        else d.say('unsupported');
        return;
      }
      // what is already on its way into a note is not carried into the next one
      const draft = nextShare(saving ? { text: '', typed: false } : card, text);
      if (saving || !draft.typed) {
        if (!saving) discard(card);
        card = fresh();
      }
      card.text = draft.text;
      card.typed = draft.typed;
      const c = card;
      if (refused) c.refused = 'unsupported';
      if (uris.length) {
        c.pending += uris.length;
        c.queue = c.queue.then(() => intake(c, uris, refused));
      } else if (refused) d.say('unsupported');
      publish();
    },
    type(text: string) {
      card.text = text;
      card.typed = true;
      publish();
    },
    /** Whether the card may be seen now (signed in, not locked). */
    setOpen(next: boolean) {
      open = next;
      if (!next) return;
      waiting.forEach((resume) => resume());
      waiting.clear();
    },
    /** True once the note and its pictures are kept and the card may leave. */
    async save(): Promise<boolean> {
      const c = card;
      const ids = c.pictures.map((p) => p.id);
      const body = shareBody(c.text, ids);
      if (body === null || saving || c.pending) return false;
      saving = true;
      publish();
      try {
        await d.createNote(body, c.id);
      } catch (e) {
        saving = false;
        publish();
        d.saveFailed(e);
        return false;
      }
      // a picture it cannot hand over now stays staged under the note, for the next start
      await d.handOver(c.id, c.pictures).catch(() => undefined);
      ids.forEach(d.release);
      c.pictures = [];
      saving = false;
      // a newer share came in meanwhile: its card stays
      if (c === card) return true;
      publish();
      return false;
    },
    /** Cancelled, closed or signed out: nothing of the card stays on the phone. */
    dispose() {
      if (!saving) discard(card);
      card = fresh();
      publish();
    },
    /** Resolves once the pictures that have arrived are dealt with (tests). */
    idle: () => card.queue,
  };
}
