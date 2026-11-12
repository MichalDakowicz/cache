import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({ aiStatus: vi.fn() }));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));

import { invalidateDefaults, knownDefaults, loadDefaults } from './chatSettings';

const status = (model: string) => ({ settings: { chatModel: model, contextK: 8 } });

beforeEach(() => {
  core.aiStatus.mockReset();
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
