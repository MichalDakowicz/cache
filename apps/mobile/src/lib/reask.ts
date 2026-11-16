const SPAN: Record<number, string> = { 1: 'a day', 7: 'a week', 14: '2 weeks' };

/** Board 08: why the password is asked for although this phone uses the fingerprint or nothing. */
export function reaskLine(days: number, fingerprint: boolean): string {
  const base = `It's been ${SPAN[days] ?? `${days} days`}. Type your password once`;
  return fingerprint ? `${base} — fingerprint works again after.` : `${base}.`;
}
