import { WORDLIST } from './wordlist';

export type GeneratorMode = 'chars' | 'words' | 'pin';

export interface GeneratorOptions {
  mode: GeneratorMode;
  /** characters, words or digits depending on mode */
  length: number;
  /** characters mode only */
  numbers: boolean;
  /** characters mode only */
  symbols: boolean;
  /** characters mode only */
  avoidLookalikes: boolean;
}

export interface GeneratedPassword {
  value: string;
  bits: number;
}

/** Slider range and default per mode, as drawn in the design. */
export const GENERATOR_LENGTHS: Record<GeneratorMode, { min: number; max: number; def: number }> = {
  chars: { min: 6, max: 64, def: 18 },
  words: { min: 3, max: 10, def: 5 },
  pin: { min: 4, max: 12, def: 6 },
};

const LETTERS = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const LOOKALIKE_LETTERS = 'lIO';
const DIGITS = '0123456789';
const CLEAR_DIGITS = '23456789';
const SYMBOLS = '!#$%&*+-=?@^_~';
/** Per word, as in the design: log2(7776) is 12.92, the number suffix is not counted. */
const BITS_PER_WORD = 12.9;

/** Uniform integer in [0, max) by rejection sampling, so no modulo bias. */
function randomInt(max: number): number {
  const limit = 0x100000000 - (0x100000000 % max);
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if ((buf[0] as number) < limit) return (buf[0] as number) % max;
  }
}

const pick = (s: string) => s[randomInt(s.length)] as string;
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(Math.round(n), min), max);

function charsPassword(o: GeneratorOptions, length: number): GeneratedPassword {
  let pool = LETTERS;
  if (!o.avoidLookalikes) pool += LOOKALIKE_LETTERS;
  if (o.numbers) pool += o.avoidLookalikes ? CLEAR_DIGITS : DIGITS;
  if (o.symbols) pool += SYMBOLS;
  const value = Array.from({ length }, () => pick(pool)).join('');
  return { value, bits: length * Math.log2(pool.length) };
}

/** Words joined with dashes and a number from 0 to 99 on the end, like the design. */
function wordsPassphrase(length: number): GeneratedPassword {
  const words = Array.from({ length }, () => WORDLIST[randomInt(WORDLIST.length)] as string);
  return { value: `${words.join('-')}-${randomInt(100)}`, bits: length * BITS_PER_WORD };
}

/**
 * Defaults match the design: characters with numbers and symbols on, 18 long. Length is clamped
 * to the slider range of the mode.
 */
export function generatePassword(options: Partial<GeneratorOptions> = {}): GeneratedPassword {
  const mode = options.mode ?? 'chars';
  const range = GENERATOR_LENGTHS[mode];
  const length = clamp(options.length ?? range.def, range.min, range.max);
  if (mode === 'pin') {
    const value = Array.from({ length }, () => pick(DIGITS)).join('');
    return { value, bits: length * Math.log2(10) };
  }
  if (mode === 'words') return wordsPassphrase(length);
  return charsPassword(
    {
      mode,
      length,
      numbers: options.numbers ?? true,
      symbols: options.symbols ?? true,
      avoidLookalikes: options.avoidLookalikes ?? false,
    },
    length,
  );
}

export type StrengthLabel = 'Weak' | 'Fair' | 'Strong' | 'Very strong';

export function strengthLabel(bits: number): StrengthLabel {
  if (bits < 40) return 'Weak';
  if (bits < 60) return 'Fair';
  if (bits < 80) return 'Strong';
  return 'Very strong';
}

/** Fill of the strength bar, 0 to 1: full at 128 bits. */
export const strengthFill = (bits: number) => Math.min(bits / 128, 1);

/** Rough upper-bound estimate for an existing password, from its length and character classes. */
export function estimateBits(password: string): number {
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 30;
  return pool ? password.length * Math.log2(pool) : 0;
}

export const WEAK_BITS = 50;
