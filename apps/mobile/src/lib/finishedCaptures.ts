/**
 * Finished captures whose save still runs, by id: whether each became a note, for pictures staged
 * late. Once a save is over the copy answers that, so its entry goes and the map stays small.
 */
export function createFinished(exists: (id: string) => Promise<boolean>) {
  const made = new Map<string, Promise<boolean>>();
  return {
    saved: (id: string): Promise<boolean> => made.get(id) ?? exists(id).catch(() => false),
    /** `create` settles whether capture `id` became a note. */
    track: (id: string, create: Promise<unknown>): void =>
      void made.set(
        id,
        create.then(
          () => true,
          () => false,
        ),
      ),
    /** The save of capture `id` is over, its pictures handed over. */
    over: (id: string): void => void made.delete(id),
  };
}
