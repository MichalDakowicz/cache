/** The saves still on their way, so leaving the app can wait for them before it pushes. */
export function createPendingSaves() {
  const pending = new Set<Promise<unknown>>();
  return {
    add<T>(save: Promise<T>): Promise<T> {
      pending.add(save);
      const drop = () => void pending.delete(save);
      save.then(drop, drop);
      return save;
    },
    settled: (): Promise<void> => Promise.allSettled([...pending]).then(() => undefined),
  };
}
