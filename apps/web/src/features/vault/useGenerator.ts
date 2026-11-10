import { useCallback, useState } from 'react';
import { generatePassword, type GeneratedPassword, type GeneratorMode } from '@cache/core';
import { GEN_DEFAULTS, generatorCall, withMode, type GenSettings } from './generatorOptions';

export interface Generator {
  settings: GenSettings;
  output: GeneratedPassword;
  setMode: (mode: GeneratorMode) => void;
  setLength: (length: number) => void;
  toggle: (key: 'numbers' | 'symbols' | 'avoidLookalikes') => void;
  again: () => void;
}

/**
 * The popover's one piece of state. It starts from the design's defaults every time it opens
 * and every change makes a fresh password. The password lives here only: closing drops it.
 */
export function useGenerator(onChange?: () => void): Generator {
  const [settings, setSettings] = useState(GEN_DEFAULTS);
  const [output, setOutput] = useState(() => generatePassword(generatorCall(GEN_DEFAULTS)));

  const apply = useCallback(
    (next: GenSettings) => {
      onChange?.();
      setSettings(next);
      setOutput(generatePassword(generatorCall(next)));
    },
    [onChange],
  );

  return {
    settings,
    output,
    setMode: (mode) => apply(withMode(settings, mode)),
    setLength: (length) => apply({ ...settings, length }),
    toggle: (key) => apply({ ...settings, [key]: !settings[key] }),
    again: () => apply(settings),
  };
}
