const SPAN: Record<number, string> = { 1: 'a day', 7: 'a week', 14: '2 weeks' };

/** Why the password is asked for even though this device uses biometrics or nothing. */
export function reaskText(days: number, biometric: boolean): string {
  const base = `It's been ${SPAN[days] ?? `${days} days`}. Type your password once`;
  return biometric ? `${base} — biometrics work again after.` : `${base}.`;
}
