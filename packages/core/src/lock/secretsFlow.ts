import type { Policy } from '../devices/policy';
import type { SecretSession } from '../secrets/session';
import { mayKeepKey, probeStillValid } from './secretsRules';

/** What a flow looked at before it started waiting. */
export interface Started {
  generation: number;
  policy: Policy;
}

/** Everything a flow reads or does, so it can be run without the app around it. */
export interface FlowEnv {
  generation: () => number;
  /** The policy as saved on this device: other tabs change it, so memory is not trusted. */
  policy: () => Policy;
  phase: () => string;
  loadKey: () => Promise<CryptoKey | null>;
  forgetKey: () => Promise<void>;
  sessionFromKey: (key: CryptoKey) => SecretSession;
  open: (session: SecretSession) => void;
}

export const begin = (env: FlowEnv): Started => ({
  generation: env.generation(),
  policy: env.policy(),
});

/** False once the app locked, secrets locked or the policy changed since `started`. */
export const isCurrent = (env: FlowEnv, started: Started): boolean =>
  probeStillValid({
    startedGeneration: started.generation,
    generation: env.generation(),
    startedPolicy: started.policy,
    policy: env.policy(),
    phase: env.phase(),
  });

/** How long a start waits for the server to answer before the absence counts. */
export const SETTLE_MS = 3000;

/**
 * The kept key, unless this device has been out of reach for too long: then secrets ask for the
 * password. A server that answers right now settles that first, so a start with network never
 * holds an old absence against the device.
 */
export async function keyWithinLimit(i: {
  limitPassed: () => boolean;
  settle: () => Promise<void>;
  load: () => Promise<CryptoKey | null>;
}): Promise<CryptoKey | null> {
  if (i.limitPassed()) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const patience = new Promise<void>((resolve) => (timer = setTimeout(resolve, SETTLE_MS)));
    await Promise.race([i.settle(), patience]);
    clearTimeout(timer);
    if (i.limitPassed()) return null;
  }
  return i.load();
}

/** Opens from the key kept on this device; asked after the key is read, so a stale call opens nothing. */
export async function openFromDevice(env: FlowEnv, started: Started): Promise<boolean> {
  const key = await env.loadKey();
  if (!key || !isCurrent(env, started)) return false;
  try {
    env.open(env.sessionFromKey(key));
  } catch {
    await env.forgetKey();
    return false;
  }
  return true;
}

/** Looks for a kept key once; true when nothing it depended on moved meanwhile. */
export async function probeKey(env: FlowEnv, started: Started, opens: boolean): Promise<boolean> {
  if (opens) await openFromDevice(env, started);
  else await env.loadKey();
  return isCurrent(env, started);
}

/**
 * A session unlocked by password: checked again after every wait, and locked on the spot when
 * the app, the secrets or the policy moved in the meantime. True when it was opened.
 */
export async function finishUnlock(
  env: FlowEnv,
  started: Started,
  session: SecretSession,
  keep: (session: SecretSession) => Promise<void>,
): Promise<boolean> {
  if (!isCurrent(env, started)) return dropped(session);
  await keep(session);
  if (!isCurrent(env, started)) return dropped(session);
  env.open(session);
  return true;
}

function dropped(session: SecretSession): false {
  session.lock();
  return false;
}

/** The key is written only while both the live and the saved policy still keep one. */
export async function keepKey(i: {
  live: () => Policy;
  saved: () => Policy;
  save: () => Promise<void>;
  forget: () => Promise<void>;
}): Promise<void> {
  const allowed = () => mayKeepKey(i.live(), i.saved());
  if (!allowed()) return;
  await i.save();
  // the policy may have moved to 'password' while the write was in flight
  if (!allowed()) await i.forget();
}

/** Secrets never stay unlocked once the app locks or the session drops. */
export function bindLockLifecycle(i: {
  onLeaveOpen: (cb: () => void) => () => void;
  onSignedOut: (cb: () => void) => () => void;
  lock: () => void;
  forgetKey: () => Promise<void>;
}): () => void {
  const stopLeave = i.onLeaveOpen(() => i.lock());
  const stopOut = i.onSignedOut(() => {
    i.lock();
    // a session that ended is no reason to keep a key on this device
    void i.forgetKey();
  });
  return () => {
    stopLeave();
    stopOut();
  };
}
