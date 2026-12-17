type Key = string | number | null;

/**
 * What the open surface's grow does when the open route or its content changes. `grownKey` is the
 * route that last grew in (null after a close): the same route again (a new doc getting its id)
 * stays, another one straight after it grows again from nothing, and a route waits for its content.
 */
export function growStep(grownKey: Key, openKey: Key, ready: boolean) {
  if (openKey === null) return 'close';
  if (!ready || grownKey === openKey) return 'stay';
  return grownKey === null ? 'grow' : 'regrow';
}
