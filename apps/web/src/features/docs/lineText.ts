const NBSP = new RegExp(String.fromCharCode(160), 'g');

/** The text of an editable element, with non-breaking spaces read as spaces. */
export const readText = (el: HTMLElement) => (el.textContent ?? '').replace(NBSP, ' ');

export const replaceAt = (lines: string[], row: number, text: string) => {
  const next = lines.slice();
  next[row] = text;
  return next;
};
