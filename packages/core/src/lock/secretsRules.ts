import type { Policy } from '../devices/policy';
import type { ConfirmResult } from '../devices/reauth';
import type { SecretsErrorCode } from '../secrets/errors';

/** What the password field can be told: sign-in's verdict, or that the vault itself is unreadable. */
export type UnlockResult = ConfirmResult | 'vault-broken';

export type ProbeState = 'idle' | 'running' | 'done';

export const keepsKey = (policy: Policy): boolean => policy === 'none' || policy === 'biometric';

/** Only an open app looks for a key kept on this device, once per lock, and never for the password policy. */
export function shouldProbe(i: {
  phase: string;
  policy: Policy;
  probe: ProbeState;
  hasSession: boolean;
}): boolean {
  return i.phase === 'open' && i.policy !== 'password' && i.probe === 'idle' && !i.hasSession;
}

/** A probe's answer counts only if nothing it depended on moved while it waited. */
export function probeStillValid(i: {
  startedGeneration: number;
  generation: number;
  startedPolicy: Policy;
  policy: Policy;
  phase: string;
}): boolean {
  return i.startedGeneration === i.generation && i.startedPolicy === i.policy && i.phase === 'open';
}

/** 0 means the session is not time-limited. */
export const isExpired = (openUntil: number, now: number): boolean =>
  openUntil > 0 && now >= openUntil;

/** The key may be written only while both the live and the persisted policy still keep one. */
export const mayKeepKey = (live: Policy, persisted: Policy): boolean =>
  keepsKey(live) && keepsKey(persisted);

/**
 * Sign-in already accepted the password, so most unwrap failures mean a broken vault, not a typo.
 * null: not a failure this board knows how to show.
 */
export function unlockFailure(code: SecretsErrorCode): UnlockResult | null {
  switch (code) {
    case 'request-failed':
      return 'unreachable';
    case 'wrong-password':
    case 'corrupt':
    case 'inconsistent':
    case 'not-setup':
      return 'vault-broken';
    default:
      return null;
  }
}
