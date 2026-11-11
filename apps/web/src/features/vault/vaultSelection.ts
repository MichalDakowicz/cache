interface Identified {
  id: string;
}

/**
 * The login the detail shows, chosen from what the list shows. With no id in the address it is
 * the first; with an id that is not in the list (trashed, filtered out, never existed) it is
 * nothing, so a shortcut can never act on a login the user is not looking at.
 */
export function pickSelected<T extends Identified>(shown: T[], routeId: string | null): T | null {
  if (routeId === null) return shown[0] ?? null;
  return shown.find((i) => i.id === routeId) ?? null;
}

/** Where the selection goes when a login leaves the list: the next one, else the previous, else none. */
export function neighbourId(shown: Identified[], id: string): string | null {
  const at = shown.findIndex((i) => i.id === id);
  if (at < 0) return null;
  return shown[at + 1]?.id ?? shown[at - 1]?.id ?? null;
}

/** What a read returns, minus the logins on their way to the trash that the server has not confirmed yet. */
export function withoutIds<T extends Identified>(items: T[], hidden: ReadonlySet<string>): T[] {
  return hidden.size ? items.filter((i) => !hidden.has(i.id)) : items;
}
