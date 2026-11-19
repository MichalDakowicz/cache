import type { Palette } from './theme';

/** Android takes selectionColor as the highlight itself, so it is the soft line tone, never the text colour. */
export const caretProps = (c: Palette) => ({
  selectionColor: c.lineHi,
  cursorColor: c.text,
  selectionHandleColor: c.text,
});
