import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({
  aiStatus: vi.fn(),
  setChatWeb: vi.fn(),
  setChatTools: vi.fn(),
  listServers: vi.fn(),
  setOnDefault: vi.fn(),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));

import {
  chatSettingsChanged,
  invalidateDefaults,
  knownDefaults,
  loadDefaults,
  webSwitchDisabled,
} from './chatSettings';
import { setServers, saveToolDefaults } from './toolServers';
import { chipFlags, toolsFlag } from './toolText';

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
  core.setChatTools.mockReset();
  core.setChatTools.mockResolvedValue(undefined);
  core.setOnDefault.mockReset();
  core.setOnDefault.mockResolvedValue(undefined);
  core.listServers.mockReset();
  core.listServers.mockResolvedValue([]);
  setServers([]);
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
  const was = {
    model: 'm',
    contextK: 8 as const,
    think: 'off' as const,
    web: false,
    tools: [] as string[],
  };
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

const server = (id: string, onDefault: boolean) => ({
  id,
  name: id,
  url: 'http://h',
  hasToken: false,
  tools: [],
  overrides: {},
  onDefault,
});

describe('the tools default of a new chat', () => {
  it('is the servers that are on for new chats', async () => {
    setServers([server('a', true), server('b', false), server('c', true)]);
    core.aiStatus.mockResolvedValueOnce(status('m'));
    invalidateDefaults();
    await new Promise((r) => setTimeout(r, 0));
    expect(knownDefaults()?.tools).toEqual(['a', 'c']);
  });
});

describe('chatSettingsChanged tools', () => {
  const was = { model: 'm', contextK: 8 as const, think: 'off' as const, web: false, tools: [] };
  it('saves the tool switches of an existing chat when they changed', () => {
    chatSettingsChanged('c1', was, { ...was, tools: ['a'] });
    expect(core.setChatTools).toHaveBeenCalledWith('c1', ['a']);
    core.setChatTools.mockClear();
    chatSettingsChanged('c3', { ...was, tools: ['a'] }, { ...was, tools: ['a'] });
    chatSettingsChanged(null, was, { ...was, tools: ['a'] });
    expect(core.setChatTools).not.toHaveBeenCalled();
  });
});

describe('Make default for tools', () => {
  it('turns on the chat servers, turns off the rest, and writes only what changed', async () => {
    setServers([server('a', true), server('b', false), server('c', false)]);
    await saveToolDefaults(['b', 'c']);
    expect(core.setOnDefault.mock.calls).toEqual([
      ['a', false],
      ['b', true],
      ['c', true],
    ]);
    core.setOnDefault.mockClear();
    await saveToolDefaults(['b', 'c']);
    expect(core.setOnDefault).not.toHaveBeenCalled();
  });
});

describe('chip flags', () => {
  it('counts only servers that still exist and joins with web', () => {
    const list = [server('a', false), server('b', false)];
    expect(toolsFlag([], list)).toBe('');
    expect(toolsFlag(['a', 'gone'], list)).toBe('1 tool');
    expect(toolsFlag(['a', 'b'], list)).toBe('2 tools');
    expect(chipFlags(false, '')).toBe('');
    expect(chipFlags(true, '')).toBe('web');
    expect(chipFlags(false, '1 tool')).toBe('1 tool');
    expect(chipFlags(true, '2 tools')).toBe('web · 2 tools');
  });
});
