import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({ aiStatus: vi.fn(), setChatWeb: vi.fn() }));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));

import {
  chatSettingsChanged,
  invalidateDefaults,
  knownDefaults,
  loadDefaults,
  webSwitchDisabled,
} from './chatSettings';

const status = (
  model: string,
  web: { enabled: boolean; address: string | null; reachable: boolean } = {
    enabled: false,
    address: null,
    reachable: false,
  },
) => ({
  settings: { chatModel: model, contextK: 8, web: web.enabled },
  web,
});

beforeEach(() => {
  core.aiStatus.mockReset();
  core.setChatWeb.mockReset();
  core.setChatWeb.mockResolvedValue(undefined);
});

describe('invalidateDefaults', () => {
  it('a read that began before it can not overwrite the newer one', async () => {
    let release: (v: unknown) => void = () => undefined;
    core.aiStatus.mockImplementationOnce(() => new Promise((r) => (release = r)));
    core.aiStatus.mockResolvedValueOnce(status('new'));
    const old = loadDefaults();
    invalidateDefaults();
    await new Promise((r) => setTimeout(r, 0));
    expect(knownDefaults()?.model).toBe('new');
    release(status('old'));
    await old;
    expect(knownDefaults()?.model).toBe('new');
  });
});

describe('the web default of a new chat', () => {
  it('is the server default, and off when the server has none', async () => {
    core.aiStatus.mockResolvedValueOnce(
      status('m', { enabled: true, address: 'http://s', reachable: true }),
    );
    invalidateDefaults();
    await new Promise((r) => setTimeout(r, 0));
    expect(knownDefaults()?.web).toBe(true);
    core.aiStatus.mockResolvedValueOnce(status('m'));
    invalidateDefaults();
    await new Promise((r) => setTimeout(r, 0));
    expect(knownDefaults()?.web).toBe(false);
  });
});

describe('an older function deploy', () => {
  it('without a web part reads the web default as off, and a failed read is tried again', async () => {
    core.aiStatus.mockResolvedValueOnce({ settings: { chatModel: 'm', contextK: 8 } });
    invalidateDefaults();
    await new Promise((r) => setTimeout(r, 0));
    expect(knownDefaults()).toMatchObject({ model: 'm', web: false });
    core.aiStatus.mockRejectedValueOnce(new Error('down'));
    invalidateDefaults();
    await new Promise((r) => setTimeout(r, 0));
    core.aiStatus.mockResolvedValueOnce(status('again'));
    const second = await loadDefaults();
    expect(second.model).toBe('again');
  });
});

describe('chatSettingsChanged', () => {
  const was = { model: 'm', contextK: 8 as const, think: 'off' as const, web: false };
  it('saves the web switch of an existing chat, only when it changed', () => {
    chatSettingsChanged('c1', was, { ...was, web: true });
    expect(core.setChatWeb).toHaveBeenCalledWith('c1', true);
    core.setChatWeb.mockClear();
    chatSettingsChanged('c1', was, { ...was, contextK: 16 });
    chatSettingsChanged(null, was, { ...was, web: true });
    expect(core.setChatWeb).not.toHaveBeenCalled();
  });
  it('writes one at a time, in order, sending only the latest waiting value', async () => {
    const release: Array<() => void> = [];
    core.setChatWeb.mockImplementation(() => new Promise<void>((r) => release.push(r)));
    chatSettingsChanged('c2', was, { ...was, web: true });
    chatSettingsChanged('c2', { ...was, web: true }, { ...was, web: false });
    chatSettingsChanged('c2', was, { ...was, web: true });
    chatSettingsChanged('c2', { ...was, web: true }, { ...was, web: false });
    expect(core.setChatWeb.mock.calls).toEqual([['c2', true]]);
    release[0]?.();
    await new Promise((r) => setTimeout(r, 0));
    expect(core.setChatWeb.mock.calls).toEqual([
      ['c2', true],
      ['c2', false],
    ]);
    release[1]?.();
    await new Promise((r) => setTimeout(r, 0));
    expect(core.setChatWeb).toHaveBeenCalledTimes(2);
    chatSettingsChanged('c2', was, { ...was, web: true });
    expect(core.setChatWeb).toHaveBeenCalledTimes(3);
    release[2]?.();
    await new Promise((r) => setTimeout(r, 0));
  });
  it('does not throw when the save fails', async () => {
    core.setChatWeb.mockRejectedValueOnce(new Error('offline'));
    expect(() => chatSettingsChanged('c1', was, { ...was, web: true })).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });
});

describe('webSwitchDisabled', () => {
  it('dims the switch without a SearXNG, but a chat with web on can turn it off', () => {
    expect(webSwitchDisabled(false, false)).toBe(true);
    expect(webSwitchDisabled(false, true)).toBe(false);
    expect(webSwitchDisabled(true, false)).toBe(false);
    expect(webSwitchDisabled(true, true)).toBe(false);
  });
});
