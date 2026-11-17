/** How often a tab looks at the shared last-activity time. */
export const IDLE_CHECK_MS = 15_000;
/** Activity is written to the shared time at most this often. */
export const ACTIVITY_WRITE_MS = 5_000;
/** A shared time this far ahead of the clock means the clock moved back; less is just skew. */
export const CLOCK_SKEW_MS = 60_000;

/**
 * Away for the whole limit (0 = Never: no idle lock). A time far in the future means the clock
 * moved back; that cannot be trusted, so it locks. A little ahead is tab-to-tab skew.
 */
export function shouldLock(now: number, lastActivity: number, limitMinutes: number): boolean {
  if (limitMinutes <= 0) return false;
  return lastActivity > now + CLOCK_SKEW_MS || now - lastActivity >= limitMinutes * 60_000;
}

/** A write that goes backwards in time is the clock stepping back: write at once. */
export const shouldWriteActivity = (now: number, lastWritten: number): boolean =>
  now < lastWritten || now - lastWritten >= ACTIVITY_WRITE_MS;

/**
 * The machine slept: no tab of this browser ran its check for the whole limit. Only the shared
 * check time says so (activity is the fallback while no check was ever written): every open tab
 * checks every few seconds, so a frozen background tab waking up while another tab is in use
 * sees a fresh time, and a wake after real sleep sees an old one whatever the pointer did since.
 */
export function sleptPast(
  now: number,
  sharedLastCheck: number | null,
  sharedLastActivity: number | null,
  limitMinutes: number,
): boolean {
  const reference = sharedLastCheck ?? sharedLastActivity;
  return limitMinutes > 0 && reference !== null && now - reference >= limitMinutes * 60_000;
}
