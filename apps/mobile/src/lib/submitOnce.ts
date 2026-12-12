/**
 * A guard for a card's submit: the button and the keyboard's Done can both fire, only the first
 * gets through. Synchronous, so it holds before any state has changed.
 */
export function createSubmitOnce(): () => boolean {
  let taken = false;
  return () => {
    if (taken) return false;
    taken = true;
    return true;
  };
}
