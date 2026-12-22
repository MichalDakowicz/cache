// The web's one-time code view; kept here until both apps read it from core.
import { totpCode, totpSecondsLeft } from '@cache/core';

/** Circumference of the ring's circle (r = 8). */
export const RING_LENGTH = 50.3;

export interface OtpView {
  code: string;
  /** Whole seconds until the code changes. */
  left: number;
  period: number;
}

/** `482 913`; eight digits read as `4829 1357`. Anything else is left whole. */
export function groupCode(code: string): string {
  if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
  if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
  return code;
}

/** The window an otpauth link asks for; thirty seconds for a bare key or anything unreadable. */
export function totpPeriod(secret: string): number {
  const text = secret.trim();
  if (!text.toLowerCase().startsWith('otpauth://')) return 30;
  try {
    const n = Number(new URL(text).searchParams.get('period'));
    return Number.isInteger(n) && n > 0 ? n : 30;
  } catch {
    return 30;
  }
}

/** How much of the ring is gone: the stroke offset for `left` of `period` seconds. */
export function ringOffset(left: number, period: number): number {
  return RING_LENGTH * (1 - Math.min(1, Math.max(0, left / period)));
}

/** The code now and the seconds it has left; null when the stored key cannot make one. */
export async function oneTimeView(totp: string, now: number = Date.now()): Promise<OtpView | null> {
  const period = totpPeriod(totp);
  try {
    return { code: await totpCode(totp, now), left: totpSecondsLeft(now, period), period };
  } catch {
    return null;
  }
}

/** Milliseconds to just past the next whole second, so the countdown ticks on the clock. */
export const untilNextSecond = (now: number = Date.now()): number => 1000 - (now % 1000) + 30;
