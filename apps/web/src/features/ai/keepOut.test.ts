import { beforeEach, describe, expect, it, vi } from 'vitest';

const updateRow = vi.fn(() => Promise.resolve());
const toast = vi.fn();
vi.mock('../sync/writes', () => ({ updateRow: (...a: unknown[]) => updateRow(...(a as [])) }));
vi.mock('../../lib/toast', () => ({ toast: (...a: unknown[]) => toast(...a) }));

const { toggleKeepOut, unlessKeptOut } = await import('./keepOut');

beforeEach(() => {
  updateRow.mockClear();
  toast.mockClear();
});

describe('toggleKeepOut', () => {
  it('turns it on with a write and a toast that can be undone', async () => {
    const run = vi.fn();
    toggleKeepOut('notes', 'n1', false, run);
    expect(updateRow).toHaveBeenCalledWith('notes', 'n1', { ai_excluded: true });
    expect(toast).toHaveBeenCalledWith('Kept out of AI', { undo: expect.any(Function) });

    const { undo } = toast.mock.calls[0]![1] as { undo: () => void };
    undo();
    await vi.waitFor(() =>
      expect(updateRow).toHaveBeenLastCalledWith('notes', 'n1', { ai_excluded: false }),
    );
  });

  it('turns it off with a plain toast and no Undo', () => {
    toggleKeepOut('docs', 'd1', true, vi.fn());
    expect(updateRow).toHaveBeenCalledWith('docs', 'd1', { ai_excluded: false });
    expect(toast).toHaveBeenCalledWith('AI can read it again');
  });
});

describe('unlessKeptOut', () => {
  it('hands on a row that is open to AI, and a row that cannot be read', async () => {
    const next = vi.fn();
    const read = vi
      .fn()
      .mockResolvedValueOnce({ ai_excluded: false })
      .mockRejectedValueOnce(new Error('x'));
    const go = unlessKeptOut(read, next);
    go('notes', 'a');
    go('docs', 'b');
    await vi.waitFor(() => expect(next).toHaveBeenCalledTimes(2));
  });

  it('drops a kept-out row, and is read again when it is turned back on', async () => {
    const next = vi.fn();
    const read = vi
      .fn()
      .mockResolvedValueOnce({ ai_excluded: true })
      .mockResolvedValueOnce({ ai_excluded: false });
    const go = unlessKeptOut(read, next);
    go('notes', 'a');
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(next).not.toHaveBeenCalled();
    go('notes', 'a');
    await vi.waitFor(() => expect(next).toHaveBeenCalledWith('notes', 'a'));
  });
});
