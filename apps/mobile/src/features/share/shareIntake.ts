import { MAX_INPUT_BYTES, type PendingImage } from '@cache/core';
import type { SharedCopy } from '../../../modules/share-in';
import type { Prepared } from '../images/addImages';
import type { StagedPicture } from '../images/stagedImages';
import { stageBatch } from '../images/stageBatch';
import type { PickedImage } from '../images/types';

export type Refusal = 'too-big' | 'unsupported' | 'not-saved';

/**
 * The longest one picture's copy may take. A cloud photo at the 25 MB limit needs 50 s on a
 * 4 Mbit/s link; past this the sender is taken to be stuck.
 */
export const COPY_TIMEOUT_MS = 60_000;

export interface IntakeDeps {
  newId: () => string;
  /** Keeps a picture's files from a start's sweep while the card has it. */
  hold: (id: string) => void;
  release: (id: string) => void;
  copy: (address: string, maxBytes: number, timeoutMs: number) => Promise<SharedCopy | null>;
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
}

/** The part of a card one picture goes into. */
export interface Intake {
  id: string;
  refused: Refusal | null;
  pictures: PendingImage[];
}

/** The picture is no longer wanted: its files go, and then the sweep may see them. */
export function dropPicture(d: IntakeDeps, id: string): void {
  d.dropPreview(id);
  void d
    .discard(id)
    .catch(() => undefined)
    .finally(() => d.release(id));
}

/** `work`, or null once `ms` passed; what arrives after that goes to `late`. */
export function within<T>(work: Promise<T>, ms: number, late: (value: T) => void) {
  return new Promise<T | null>((resolve) => {
    let over = false;
    const timer = setTimeout(() => {
      over = true;
      resolve(null);
    }, ms);
    void work.then(
      (value) => {
        if (over) return late(value);
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/**
 * One shared picture: copied, checked by its bytes, then kept like a capture bar picture. Says
 * nothing and keeps nothing once `current` is false (the card was replaced or closed).
 */
export async function takeShared(
  d: IntakeDeps,
  into: Intake,
  address: string,
  current: () => boolean,
  changed: () => void,
): Promise<void> {
  const live = d.session();
  const say = (why: Refusal) => {
    if (!current() || !live()) return;
    into.refused = why;
    d.say(why);
  };
  const copy = await within(
    d.copy(address, MAX_INPUT_BYTES, COPY_TIMEOUT_MS),
    COPY_TIMEOUT_MS,
    (late) => late && 'uri' in late && d.deleteFile(late.uri),
  );
  if (!copy) return say('unsupported');
  if ('tooBig' in copy) return say('too-big');
  if (!current() || !live()) return d.deleteFile(copy.uri);
  const picked = { ...copy, mimeType: d.typeOf(copy.uri) };
  await stageBatch([picked], into.id, {
    live,
    current: () => (current() ? into.id : ''),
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
      into.pictures.push(record);
      changed();
    },
    // its card was replaced or closed meanwhile
    late: (_, id) => dropPicture(d, id),
    drop: (id) => dropPicture(d, id),
    fail: () => say('not-saved'),
    done: d.deleteFile,
  });
}

/** A share's pictures, one at a time, each only once the card may be seen. */
export async function takeAll(
  d: IntakeDeps,
  into: Intake & { pending: number },
  addresses: string[],
  refused: boolean,
  card: {
    current: () => boolean;
    opened: () => Promise<void>;
    say: (why: Refusal) => void;
    changed: () => void;
  },
): Promise<void> {
  for (const [at, address] of addresses.entries()) {
    await card.opened();
    if (!card.current()) return;
    if (refused && at === 0) d.say('unsupported');
    try {
      await takeShared({ ...d, say: card.say }, into, address, card.current, card.changed);
    } finally {
      into.pending -= 1;
      if (card.current()) card.changed();
    }
  }
}
