import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  copy: vi.fn<(text: string, ms: number) => Promise<boolean>>(async () => true),
  toast: vi.fn(),
  refresh: vi.fn(async () => {}),
  seconds: 30,
  moved: () => {},
}));
vi.mock('../../../modules/secret-guard', () => ({ secretClip: { copy: h.copy } }));
vi.mock('../../native/clipboard', () => ({ copyToClipboard: async () => true }));
vi.mock('../../ui/Toast', () => ({ toast: h.toast }));
vi.mock('../device/deviceState', () => ({
  currentPolicy: () => ({ clipboardClearSeconds: h.seconds }),
}));
vi.mock('../../native/appState', () => ({ onAppState: () => () => {} }));
vi.mock('../../native/network', () => ({ onConnectivity: () => () => {} }));
vi.mock('../../native/keepLive', () => ({ keepLive: (s: () => () => void) => s() }));
vi.mock('@cache/core', () => ({
  refreshSecretsCopy: h.refresh,
  subscribeSecrets: (moved: () => void) => ((h.moved = moved), () => {}),
}));

import { copySecret } from './copy';
import { startSecretsMirror } from './mirror';

beforeEach(() => vi.clearAllMocks());

describe('copying a secret', () => {
  it.each([
    [15, 'Password copied · clears in 15 s'],
    [60, 'Password copied · clears in 1 min'],
  ])('clears after the %i s this phone chose, and says so', async (seconds, text) => {
    h.seconds = seconds;
    await copySecret('hunter2', 'Password copied');
    expect(h.copy).toHaveBeenCalledWith('hunter2', seconds * 1000);
    expect(h.toast).toHaveBeenCalledWith(text, { seconds });
  });

  it('claims nothing when the clipboard refused', async () => {
    h.copy.mockResolvedValueOnce(false);
    await copySecret('hunter2', 'Password copied');
    expect(h.toast).not.toHaveBeenCalled();
  });
});

describe('the secrets mirror', () => {
  it('reads again for a change that arrived during a read, one read at a time', async () => {
    vi.useFakeTimers();
    let finish = () => {};
    h.refresh.mockImplementationOnce(() => new Promise<void>((r) => (finish = r)));
    const stop = startSecretsMirror();
    h.moved();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.refresh).toHaveBeenCalledTimes(2);
    stop();
    vi.useRealTimers();
  });
});
