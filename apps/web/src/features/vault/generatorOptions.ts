import {
  GENERATOR_LENGTHS,
  strengthFill,
  strengthLabel,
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
