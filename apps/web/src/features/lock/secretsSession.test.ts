import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SecretSession } from '@cache/core';
import {
  expireSecrets,
  extendSecrets,
  secretsOpenUntil,
  lockSecrets,
  probeState,
  secretsGeneration,
  secretsSession,
  setProbeState,
  setSecretsSession,
} from './secretsSession';
import { shouldProbe } from './secretsRules';
import { openVaultPop, vaultPopSnapshot } from '../vault/vaultPopStore';
import {
  closeContextMenu,
  isContextMenuOpen,
  openContextMenu,
  VAULT_MENU,
} from '../../ui/menuStore';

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

describe('the timer reaching zero', () => {
  it('locks this tab and tells no other tab', async () => {
    const session = fakeSession();
    setSecretsSession(session, 60_000);
    expireSecrets();
    expect(session.lock).toHaveBeenCalled();
    expect(secretsSession()).toBeNull();
    await sleep(30);
    expect(heard).toEqual([]);
  });
});

describe('menus when secrets lock', () => {
  afterEach(() => closeContextMenu());

  it('closes the vault menu', () => {
    openContextMenu([], 0, 0, VAULT_MENU);
    lockSecrets(false);
    expect(isContextMenuOpen()).toBe(false);
  });

  it("leaves another screen's menu open", () => {
    openContextMenu([], 0, 0, 'note');
    lockSecrets(false);
    expect(isContextMenuOpen()).toBe(true);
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

describe('extending the window while typing', () => {
  const fake = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });

  it('pushes the end out and keeps the session past the old end', async () => {
    fake();
    const session = fakeSession();
    setSecretsSession(session, 60_000);
    await vi.advanceTimersByTimeAsync(50_000);
    extendSecrets();
    expect(secretsOpenUntil()).toBe(Date.now() + 60_000);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(secretsSession()).toBe(session);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(secretsSession()).toBeNull();
  });

  it('is throttled to once every ten seconds', async () => {
    fake();
    setSecretsSession(fakeSession(), 60_000);
    await vi.advanceTimersByTimeAsync(11_000);
    extendSecrets();
    const first = secretsOpenUntil();
    await vi.advanceTimersByTimeAsync(5_000);
    extendSecrets();
    expect(secretsOpenUntil()).toBe(first);
    await vi.advanceTimersByTimeAsync(5_000);
    extendSecrets();
    expect(secretsOpenUntil()).toBeGreaterThan(first);
  });

  it('never opens a locked session or limits an unlimited one', async () => {
    fake();
    extendSecrets();
    expect(secretsSession()).toBeNull();
    expect(secretsOpenUntil()).toBe(0);
    const session = fakeSession();
    setSecretsSession(session, 0);
    await vi.advanceTimersByTimeAsync(20_000);
    extendSecrets();
    expect(secretsOpenUntil()).toBe(0);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(secretsSession()).toBe(session);
  });

  it('cannot revive an expired window', async () => {
    fake();
    setSecretsSession(fakeSession(), 15_000);
    await vi.advanceTimersByTimeAsync(15_000);
    extendSecrets();
    expect(secretsSession()).toBeNull();
  });
});

describe('locking drops the vault popovers', () => {
  it('a generator open on the vault is gone at once, with what it held', () => {
    const use = vi.fn();
    openVaultPop(
      { kind: 'generate', purpose: 'draft', itemId: null, use },
      { rect: { left: 0, top: 0, right: 0, bottom: 0 } },
    );
    lockSecrets(false);
    expect(vaultPopSnapshot()).toBeNull();
  });
});
