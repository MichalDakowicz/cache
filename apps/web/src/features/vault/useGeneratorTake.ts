import { useEffect, useMemo, useRef, useState } from 'react';
import { extendSecrets } from '../lock/secretsSession';
import { copyPasswordValue } from './copyPasswordValue';
import { createTaker } from './generatorTake';

/** Use and Copy for the generator popover; `busy` is true while a password is being kept. */
export function useGeneratorTake(
  onUse: (password: string) => Promise<boolean> | boolean,
  onDone: () => void,
) {
  const latest = useRef({ onUse, onDone });
  latest.current = { onUse, onDone };
  const alive = useRef(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const taker = useMemo(
    () =>
      createTaker({
        take: (password) => latest.current.onUse(password),
        copy: copyPasswordValue,
        extend: extendSecrets,
        alive: () => alive.current,
        onBusy: setBusy,
      }),
    [],
  );

  return {
    busy,
    copy: (password: string) => void taker.copy(password),
    use: async (password: string) => {
      if (await taker.use(password)) latest.current.onDone();
    },
  };
}
