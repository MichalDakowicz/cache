import type { PendingImage } from '@cache/core';
import type { SharePayload } from '../../../modules/share-in';
import { nextShare, shareBody, sharedText } from '../../lib/shareText';
import { createStore } from '../../lib/store';
import { dropPicture, takeShared, type IntakeDeps, type Refusal } from './shareIntake';
import { createShareKeeper, newCard, type Card, type DraftSlot } from './shareKeeper';

export type { Refusal };

export interface ShareDeps extends IntakeDeps {
  /** Says why and ends the share window: nothing usable came. */
  close: (why: Refusal) => void;
  /** Ends the share window: its share was already saved or cancelled. */
  finish: () => void;
  /** Throws when the note could not be queued durably. */
  createNote: (body: string, id: string) => Promise<void>;
  noteExists: (id: string) => Promise<boolean>;
  handOver: (note: string, records: PendingImage[]) => Promise<void>;
  saveFailed: (e: unknown) => void;
  /** The card as kept in the encrypted store, for after the process died. */
  draft: DraftSlot;
}

/**
 * What the share card holds and does, apart from React: one per app run, so a window Android
 * builds again finds it as it was. Pictures are copied and kept one at a time, only while the
 * card may be seen; nothing is written while the lock is in front.
 */
export function createShareController(d: ShareDeps) {
  const view = createStore({
    text: '',
    pictures: [] as string[],
    busy: false,
    saving: false,
    /** Goes up when a new card follows a finished one. */
    round: 0,
  });
  const fresh = () => newCard(d.newId());
  const keeper = createShareKeeper(d.draft);
  let card = fresh();
  /** A share is on the card. */
  let live = false;
  /** The card was saved, cancelled or closed; the next share gets a new one. */
  let done = false;
  let loaded = false;
  let saving = false;
  let open = false;
  let round = 0;
  const later: SharePayload[] = [];
  const waiting = new Set<() => void>();

  const keep = () => {
    if (open && live && !done) keeper.keep(card);
  };
  const publish = () => {
    view.set({
      text: card.text,
      pictures: card.pictures.map((p) => p.id),
      busy: saving || card.pending > 0,
      saving,
      round,
    });
    keep();
  };
  const opened = () => (open ? Promise.resolve() : new Promise<void>((r) => void waiting.add(r)));
  const empty = (c: Card) => !c.pictures.length && !c.text.trim() && !c.pending;
  const discard = (c: Card) => {
    c.pictures.forEach((p) => dropPicture(d, p.id));
    c.pictures = [];
  };
  const handOver = async (note: string, records: PendingImage[]) => {
    // a picture it cannot hand over now stays staged under the note, for the next start
    await d.handOver(note, records).catch(() => undefined);
    records.forEach((p) => d.release(p.id));
  };

  /** The card of a run that was killed. */
  function load() {
    loaded = true;
    const stored = keeper.read();
    if (!stored) return;
    const c: Card = { ...fresh(), ...stored };
    card = c;
    live = true;
    for (const p of c.pictures) {
      d.hold(p.id);
      d.preview(p.id);
    }
    // killed between the note being queued and the draft being cleared
    void d
      .noteExists(c.id)
      .then(async (exists) => {
        if (!exists || card !== c || done) return;
        done = true;
        keeper.over();
        d.finish();
        await handOver(c.id, c.pictures);
      })
      .catch(() => undefined);
  }

  async function intake(c: Card, addresses: string[], refused: boolean): Promise<void> {
    for (const [at, address] of addresses.entries()) {
      await opened();
      if (c !== card) return;
      if (refused && at === 0) d.say('unsupported');
      try {
        await takeShared(d, c, address, () => c === card, publish);
      } finally {
        c.pending -= 1;
        if (c === card) publish();
      }
    }
    if (c === card && c.refused && empty(c)) {
      done = true;
      keeper.over();
      d.close(c.refused);
    }
  }

  /** A message about this card, once it may be seen. */
  const tell = (c: Card, why: Refusal) => {
    if (open) return d.say(why);
    void opened().then(() => c === card && d.say(why));
  };

  function apply(payload: SharePayload) {
    const text = sharedText(payload);
    const { uris, refused } = payload;
    const launch = payload.from !== 'new' && (!live || done);
    if (done) {
      card = fresh();
      done = false;
      live = false;
      round += 1;
    }
    if (refused && !text && !uris.length) {
      if (empty(card)) {
        done = true;
        keeper.over();
        d.close('unsupported');
      } else tell(card, 'unsupported');
      return;
    }
    if (!open && payload.from === 'new') keeper.replaced();
    const draft = nextShare(card, text);
    if (!draft.typed) {
      discard(card);
      card = fresh();
    }
    live = true;
    card.fromLaunch = launch;
    card.text = draft.text;
    card.typed = draft.typed;
    const c = card;
    if (uris.length) {
      c.pending += uris.length;
      c.queue = c.queue.then(() => intake(c, uris, refused));
    } else if (refused) tell(c, 'unsupported');
    publish();
  }

  const drain = () => later.splice(0).forEach(apply);

  /** Cancelled, closed or signed out: nothing of the card stays on the phone. */
  function dispose() {
    if (!saving) discard(card);
    later.length = 0;
    done = true;
    keeper.over();
    card = fresh();
  }

  return {
    view,
    arrive(payload: SharePayload) {
      if (!loaded) load();
      // Android delivering the window's first share again, after it was already taken
      if (payload.from === 'replay' && payload.token === keeper.window()) {
        if (!live || done) d.finish();
        else publish();
        return;
      }
      keeper.came(payload.token);
      if (saving) later.push(payload);
      else apply(payload);
    },
    type(text: string) {
      // a change during a save would not be in the note
      if (!saving && !done) {
        card.text = text;
        card.typed = true;
      }
      publish();
    },
    /** Whether the card may be seen now (signed in, not locked). */
    setOpen(next: boolean) {
      open = next;
      if (!next) return;
      keep();
      waiting.forEach((resume) => resume());
      waiting.clear();
    },
    /** True once the note and its pictures are kept and the card may leave. */
    async save(): Promise<boolean> {
      const c = card;
      const body = shareBody(
        c.text,
        c.pictures.map((p) => p.id),
      );
      if (body === null || saving || done || c.pending) return false;
      saving = true;
      publish();
      try {
        await d.createNote(body, c.id);
      } catch (e) {
        saving = false;
        // what was to be saved stays: a share that came meanwhile follows it
        c.typed = true;
        publish();
        d.saveFailed(e);
        drain();
        return false;
      }
      keeper.over();
      await handOver(c.id, c.pictures);
      saving = false;
      done = true;
      if (!later.length) return true;
      // a newer share came in meanwhile: it gets the next card
      drain();
      return false;
    },
    dispose,
    /** The sign-in ended: the card goes from the screen too. */
    forget() {
      dispose();
      publish();
    },
    /** Resolves once the pictures that have arrived are dealt with (tests). */
    idle: () => card.queue,
  };
}
