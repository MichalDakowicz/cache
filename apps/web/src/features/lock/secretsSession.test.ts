import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecretSession } from '@cache/core';
import {
  lockSecrets,
  probeState,
  secretsGeneration,
  secretsSession,
  setProbeState,
  setSecretsSession,
} from './secretsSession';
import { shouldProbe } from './secretsRules';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fakeSession = () => ({ locked: false, lock: vi.fn() }) as unknown as SecretSession;

let peer: BroadcastChannel;
let heard: unknown[];

beforeEach(async () => {
  lockSecrets(false);
  await sleep(10);
  heard = [];
  peer = new BroadcastChannel('cache-secrets');
  peer.onmessage = (e) => heard.push(e.data);
});

afterEach(() => {
  peer.close();
  vi.useRealTimers();
});

describe('who hears about a lock', () => {
  it('other tabs hear a lock the user asked for', async () => {
    lockSecrets();
    await sleep(30);
    expect(heard).toEqual(['lock']);
  });

  it('two locks in one tick say it once', async () => {
    lockSecrets();
    lockSecrets();
    await sleep(30);
    expect(heard).toEqual(['lock']);
  });

  it('a later lock says it again', async () => {
    lockSecrets();
    await Promise.resolve();
    lockSecrets();
    await sleep(30);
    expect(heard).toEqual(['lock', 'lock']);
  });

  it('a quiet lock says nothing', async () => {
    lockSecrets(false);
    await sleep(30);
    expect(heard).toEqual([]);
  });

  it('this tab expiring says nothing, so no other tab is cut', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const session = fakeSession();
    setSecretsSession(session, 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(session.lock).toHaveBeenCalled();
    expect(secretsSession()).toBeNull();
    vi.useRealTimers();
    await sleep(30);
    expect(heard).toEqual([]);
  });
});

describe('a lock from another tab', () => {
  it('locks here, resets the probe so the nothing policy looks again, and repeats nothing', async () => {
    const session = fakeSession();
    setSecretsSession(session, 0);
    setProbeState('done');
    const before = secretsGeneration();
    peer.postMessage('lock');
    await sleep(50);
    expect(session.lock).toHaveBeenCalled();
    expect(secretsSession()).toBeNull();
    expect(secretsGeneration()).toBe(before + 1);
    expect(probeState()).toBe('idle');
    const look = { phase: 'open', policy: 'none', probe: probeState(), hasSession: false } as const;
    expect(shouldProbe(look)).toBe(true);
    expect(heard).toEqual([]);
  });
});
