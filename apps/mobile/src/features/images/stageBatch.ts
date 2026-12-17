import type { PendingImage } from '@cache/core';
import type { Prepared } from './addImages';
import type { StagedPicture } from './stagedImages';

export interface BatchDeps {
  /** False once the sign-in the batch began in has ended. */
  live: () => boolean;
  /** The capture the bar holds now. */
  current: () => string;
  newId: () => string;
  read: (uri: string) => Promise<Uint8Array>;
  put: (pic: StagedPicture, owner: string) => Promise<PendingImage>;
  /** Its line goes into the bar now, kept with the draft. */
  show: (id: string, record: PendingImage) => void;
  /** Its capture was finished meanwhile: it follows the note that capture became. */
  late: (owner: string, id: string, record: PendingImage) => void;
  drop: (id: string) => void;
  fail: () => void;
  /** The picker's or keyboard's file is no longer needed. */
  done: (uri: string) => void;
}

/**
 * Stages a batch for the capture `owner` it was picked in, one picture at a time: each file is
 * kept, then its line goes in at once (not after the batch). A picture staged after its capture was
 * finished goes with that capture, never into the next; one staged after a sign-out is deleted.
 */
export async function stageBatch(ready: Prepared[], owner: string, d: BatchDeps): Promise<void> {
  for (const { src, display } of ready) {
    const id = d.newId();
    try {
      if (!d.live()) continue;
      // its type is what its bytes are, not the picker's word for it
      const original = { bytes: await d.read(src.uri), mime: display.originalMime };
      const { width, height } = display;
      const record = await d.put({ id, width, height, name: src.name, display, original }, owner);
      if (!d.live()) d.drop(id);
      else if (owner === d.current()) d.show(id, record);
      else d.late(owner, id, record);
    } catch {
      // no room on this phone: left out, like a refused file
      d.drop(id);
      d.fail();
    } finally {
      d.done(src.uri);
    }
  }
}
