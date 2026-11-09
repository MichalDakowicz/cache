import { WORDLIST } from './wordlist';

export interface GeneratorOptions {
  mode: 'chars' | 'words' | 'pin';
  /** characters, words or digits depending on mode */
  length: number;
  numbers?: boolean;
  symbols?: boolean;
  avoidLookalikes?: boolean;
}

export interface GeneratedPassword {
  value: string;
  bits: number;
}

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?';
const WORD_SYMBOLS = '-_.!@#';
const LOOKALIKES = /[O0oIl1|]/g;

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

function charsPassword(o: GeneratorOptions): GeneratedPassword {
  const clean = (s: string) => (o.avoidLookalikes ? s.replace(LOOKALIKES, '') : s);
  const classes = [clean(LOWER), clean(UPPER)];
  if (o.numbers) classes.push(clean(DIGITS));
  if (o.symbols) classes.push(SYMBOLS);
  const pool = classes.join('');
  const length = Math.max(o.length, classes.length);
  const chars = classes.map(pick);
  while (chars.length < length) chars.push(pick(pool));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j] as string, chars[i] as string];
  }
  return { value: chars.join(''), bits: length * Math.log2(pool.length) };
}

function wordsPassphrase(o: GeneratorOptions): GeneratedPassword {
  const count = Math.max(o.length, 2);
  const words = Array.from({ length: count }, () => WORDLIST[randomInt(WORDLIST.length)] as string);
  let bits = count * Math.log2(WORDLIST.length);
  if (o.numbers) {
    const at = randomInt(count);
    words[at] += pick(DIGITS);
    bits += Math.log2(count * DIGITS.length);
  }
  let sep = '-';
  if (o.symbols) {
    sep = pick(WORD_SYMBOLS);
    bits += Math.log2(WORD_SYMBOLS.length);
  }
  return { value: words.join(sep), bits };
}

export function generatePassword(options: GeneratorOptions): GeneratedPassword {
  if (options.mode === 'pin') {
    const length = Math.max(options.length, 1);
    const value = Array.from({ length }, () => pick(DIGITS)).join('');
    return { value, bits: length * Math.log2(10) };
  }
  return options.mode === 'words' ? wordsPassphrase(options) : charsPassword(options);
}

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
