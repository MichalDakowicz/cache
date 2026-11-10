import { useCallback, useState } from 'react';
import type { GeneratorMode } from '@cache/core';
import {
  changeLength,
  changeMode,
  flipSwitch,
  freshGen,
  GEN_DEFAULTS,
  nextGen,
  sameSettings,
  type GenChange,
  type GenState,
  type GenSwitch,
} from './generatorOptions';

export interface Generator extends GenState {
  setMode: (mode: GeneratorMode) => void;
  setLength: (length: number) => void;
  toggle: (key: GenSwitch) => void;
  again: () => void;
}

/**
 * The popover's one piece of state. It starts from the design's defaults every time it opens
 * and every change makes a fresh password. Changes are functional, so two in the same tick
 * both land. The password lives here only: closing drops it. `onChange` runs on every change.
 */
export function useGenerator(onChange: () => void): Generator {
  const [state, setState] = useState(() => freshGen(GEN_DEFAULTS));

  const apply = useCallback(
    (change: GenChange) => {
      onChange();
      setState((prev) => nextGen(prev, change));
    },
    [onChange],
  );

  return {
    ...state,
    setMode: (mode) => apply(changeMode(mode)),
    setLength: (length) => apply(changeLength(length)),
    toggle: (key) => apply(flipSwitch(key)),
    again: () => apply(sameSettings),
  };
}
