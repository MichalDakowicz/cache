/** What an open editor does with the stored text the local copy hands it. */
export type StoredMove =
  /** It already shows that text. */
  | 'same'
  /** A save of its own coming back late (the view lags the writes): it already holds newer text. */
  | 'own'
  /** Another device's text while typing waits: the local text stays and says so. */
  | 'elsewhere'
  /** Nothing new since last time while typing waits. */
  | 'wait'
  /** Another device's text and nothing typed waits: it replaces the editor's. */
  | 'take';

const KEEP = 64;

/**
 * The texts one editor sent to be saved. Saves run one after another and the local copy is read
 * back after each, so the copy can show any of them, not only the last one sent.
 */
export function createSentTexts(first: string) {
  const sent = new Set([first]);
  return {
    /** Returns what takes it back, for a write that failed (a text already there stays). */
    add(text: string) {
      const had = sent.has(text);
      sent.delete(text);
      sent.add(text);
      if (sent.size > KEEP) sent.delete(sent.values().next().value as string);
      return () => {
        if (!had) sent.delete(text);
      };
    },
    has: (text: string) => sent.has(text),
    /** The stored copy caught up with the editor: only that text can still come back. */
    settle(text: string) {
      sent.clear();
      sent.add(text);
    },
  };
}
export type SentTexts = ReturnType<typeof createSentTexts>;

export function judgeStored(o: {
  same: boolean;
  /** The stored text differs from the one seen last time. */
  changed: boolean;
  ours: boolean;
  busy: boolean;
}): StoredMove {
  if (o.same) return 'same';
  if (o.ours) return 'own';
  if (o.busy) return o.changed ? 'elsewhere' : 'wait';
  return 'take';
}
