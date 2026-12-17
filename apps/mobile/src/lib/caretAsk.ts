/** How long an input just given the caret may report where native put it before the asked caret lands. */
export const PLACE_MS = 400;

/**
 * The caret asked of an input just given it. Until it reports that caret, what it reports is where
 * native put it on focus (often 0), not the owner's caret: a Backspace read against that would take
 * the line's marker away (a joined heading lost its `# `). Typing ends the wait: native is live.
 */
export function createCaretAsk(now: () => number = Date.now) {
  let asked: { offset: number; at: number } | null = null;
  return {
    ask(offset: number) {
      asked = { offset, at: now() };
    },
    /** Whether a reported selection is the input's real caret. */
    real(start: number, end: number): boolean {
      if (!asked) return true;
      const landed = start === asked.offset && end === asked.offset;
      if (!landed && now() - asked.at < PLACE_MS) return false;
      asked = null;
      return true;
    },
    typed() {
      asked = null;
    },
  };
}
