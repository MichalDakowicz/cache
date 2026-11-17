import { useEffect, useState } from 'react';
import { getSyncEngine } from './syncInstance';

/** How many notes have an edit that is not on the server yet; 0 until it is known. */
export function useWaiting(): number {
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    let live = true;
    let stop: (() => void) | undefined;
    const read = async (engine: Awaited<ReturnType<typeof getSyncEngine>>) => {
      const refs = await engine.unsyncedRows().catch(() => null);
      if (live && refs) setWaiting(refs.length);
    };
    void getSyncEngine().then(
      (engine) => {
        if (!live) return;
        stop = engine.subscribe(() => void read(engine));
        void read(engine);
      },
      () => undefined,
    );
    return () => {
      live = false;
      stop?.();
    };
  }, []);
  return waiting;
}
