/** A picture just added to a note: its row grows in once, at the shape it already has. */
const fresh = new Map<string, number | undefined>();

export function markGrow(id: string, size?: { width: number | null; height: number | null }): void {
  const { width, height } = size ?? {};
  fresh.set(id, width && height ? width / height : undefined);
}

/** True, with its shape, the first time a row asks; later and for old pictures, null. */
export function takeGrow(id: string): { ratio: number | undefined } | null {
  if (!fresh.has(id)) return null;
  const ratio = fresh.get(id);
  fresh.delete(id);
  return { ratio };
}

/** Reduced motion shows the row at once. */
export const growsIn = (isNew: boolean, calm: boolean): boolean => isNew && !calm;
