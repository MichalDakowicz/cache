/**
 * When the sheet shrinks back into its card, focus goes to the card too. Left alone it would
 * drop to the page, and the sheet's own editable text must never be what keeps it. Focus the
 * user has already moved somewhere else is left where it is.
 */
export function returnFocus(sheet: HTMLElement | null, id: string, swap: boolean): void {
  if (swap) return;
  const active = document.activeElement;
  const free = !active || active === document.body || !!sheet?.contains(active);
  if (!free) return;
  document.querySelector<HTMLElement>(`[data-note-id="${id}"]`)?.focus({ preventScroll: true });
}
