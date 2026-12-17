import { beforeEach, describe, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({ askStream: vi.fn(), createChat: vi.fn() }));
const rows = vi.hoisted(() => ({
  readRow: vi.fn(async () => null as Record<string, unknown> | null),
}));
// the workspace an Ask goes out in is not what these tests are about
vi.mock('../workspaces/searchScope', () => ({
  resolveAskScope: async () => ({ workspace: null, folder: null }),
}));
vi.mock('@cache/core', async (orig) => ({ ...(await orig<object>()), ...core }));
vi.mock('../sync/writes', () => rows);
vi.mock('../../lib/nav', () => ({ navigate: vi.fn() }));

import { forgetAbouts, sendQuestion } from './askActions';
import { dropAllRuns } from './askRuns';

const settings = {
  model: 'm',
  contextK: 8 as const,
  think: 'off' as const,
  web: false,
  tools: [] as string[],
};

beforeEach(() => {
  dropAllRuns();
  forgetAbouts();
  vi.clearAllMocks();
  core.askStream.mockImplementation(() =>
    (async function* () {
      yield await new Promise<never>(() => undefined);
    })(),
  );
});

describe('a chat about a doc that is then kept out of AI', () => {
  it('goes on with plain questions instead of resending the doc', async () => {
    core.createChat.mockResolvedValue({ id: 'c' });
    const ask = (about?: { kind: 'doc'; id: string }) =>
      sendQuestion({
        q: 'q',
        mode: 'ask',
        settings,
        about,
        chatId: about ? null : 'c',
        turns: [],
        offline: false,
      });
    await ask({ kind: 'doc', id: 'd' });
    expect(core.askStream).toHaveBeenLastCalledWith(
      expect.objectContaining({ about: { kind: 'doc', id: 'd' } }),
      expect.anything(),
    );
    rows.readRow.mockResolvedValue({ id: 'd', ai_excluded: true });
    await ask();
    expect(rows.readRow).toHaveBeenCalledWith('docs', 'd');
    expect(core.askStream.mock.calls.at(-1)?.[0]).not.toHaveProperty('about');
    rows.readRow.mockResolvedValue(null);
  });
});
