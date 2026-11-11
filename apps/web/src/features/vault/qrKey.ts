import { isValidTotp } from '@cache/core';

export type QrReason = 'none' | 'not-key';
export type QrKeyResult = { ok: true; key: string } | { ok: false; reason: QrReason };

/** What a decoded QR is worth: only a TOTP otpauth link that makes a code becomes the key. */
export function qrKeyResult(text: string | null): QrKeyResult {
  if (text === null) return { ok: false, reason: 'none' };
  const key = text.trim();
  if (!key.toLowerCase().startsWith('otpauth://totp/') || !isValidTotp(key)) {
    return { ok: false, reason: 'not-key' };
  }
  return { ok: true, key };
}
