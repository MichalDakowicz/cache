import {
  generatePassword,
  GENERATOR_LENGTHS,
  strengthFill,
  strengthLabel,
  type GeneratedPassword,
  type GeneratorMode,
  type GeneratorOptions,
} from '@cache/core';

/** What the popover shows controls for. Always starts from these: nothing is remembered. */
export interface GenSettings {
  mode: GeneratorMode;
  length: number;
  numbers: boolean;
  symbols: boolean;
  avoidLookalikes: boolean;
}

export const GEN_DEFAULTS: GenSettings = {
  mode: 'chars',
  length: GENERATOR_LENGTHS.chars.def,
  numbers: true,
  symbols: true,
  avoidLookalikes: false,
};

export const GEN_MODES: { mode: GeneratorMode; label: string }[] = [
  { mode: 'chars', label: 'Characters' },
  { mode: 'words', label: 'Words' },
  { mode: 'pin', label: 'PIN' },
];

/** Another mode brings its own length range and default; the switches stay as they were. */
export const withMode = (s: GenSettings, mode: GeneratorMode): GenSettings => ({
  ...s,
  mode,
  length: GENERATOR_LENGTHS[mode].def,
});

/** The generator's own options for these settings. */
export const generatorCall = (s: GenSettings): GeneratorOptions => ({ ...s });

/** What the popover holds: the settings and the password they just made. */
export interface GenState {
  settings: GenSettings;
  output: GeneratedPassword;
}

export const freshGen = (settings: GenSettings): GenState => ({
  settings,
  output: generatePassword(generatorCall(settings)),
});

/** A change to the settings, applied to whatever they are when it runs. */
export type GenChange = (s: GenSettings) => GenSettings;

export type GenSwitch = 'numbers' | 'symbols' | 'avoidLookalikes';

export const changeMode =
  (mode: GeneratorMode): GenChange =>
  (s) =>
    withMode(s, mode);
export const changeLength =
  (length: number): GenChange =>
  (s) => ({ ...s, length });
export const flipSwitch =
  (key: GenSwitch): GenChange =>
  (s) => ({ ...s, [key]: !s[key] });
export const sameSettings: GenChange = (s) => s;

/** Every change makes a fresh password from the settings as they are by then, never from a stale copy. */
export const nextGen = (prev: GenState, change: GenChange): GenState =>
  freshGen(change(prev.settings));

/** Below this many bits the strength line takes the warning colour, as drawn. */
const WARN_BELOW_BITS = 60;

export interface StrengthView {
  text: string;
  /** Bar fill as a CSS width. */
  width: string;
  warn: boolean;
}

/** `Very strong · ~116 bits` with the bar's fill and colour. */
export function strengthView(bits: number): StrengthView {
  return {
    text: `${strengthLabel(bits)} · ~${Math.round(bits)} bits`,
    width: `${strengthFill(bits) * 100}%`,
    warn: bits < WARN_BELOW_BITS,
  };
}
