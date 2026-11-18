import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SyncEngine } from '../sync/engineTypes';
import type { SyncConflict } from '../sync/types';
import { createConflictChoices, type ConflictEditor } from './conflictChoices';
import { openMergeWindow } from './mergeWindow';
import { conflictText } from './sheetText';

afterEach(() => vi.useRealTimers());

const conflict: SyncConflict = {
  table: 'notes',
  id: 'n1',
  mine: 'x\nb',
  theirs: 'a\nc',
  base: 'a\nb',
  theirsUpdatedAt: 'u2',
  editedBy: null,
  mineOffline: true,
  at: 't',
};

function setup() {
  let text = 'x\nb';
  const editor: ConflictEditor = {
    read: () => text,
    replace: vi.fn((t: string) => void (text = t)),
    rebase: vi.fn(),
    flush: vi.fn(() => Promise.resolve()),
  };
  const engine = {
    row: vi.fn(() => Promise.resolve({ body: 'x\nb' })),
    resolve: vi.fn(() => Promise.resolve('resolved')),
  } as unknown as SyncEngine;
  const toast = vi.fn();
  const merging = { start: vi.fn(), stop: vi.fn(), clear: vi.fn() };
  const choices = createConflictChoices({
    engine: () => Promise.resolve(engine),
    findEditor: () => editor,
    startMerging: merging.start,
    stopMerging: merging.stop,
    clearFlipped: merging.clear,
    toast,
    fail: vi.fn(),
    openWindow: (seconds, end) => openMergeWindow(seconds, end, () => () => undefined),
    text: conflictText('phone'),
  });
  return { choices, engine, editor, toast, merging };
}

describe('conflict choices', () => {
  it('keeps one side in one step and says so in the phone words', async () => {
    const s = setup();
    await s.choices.keepSide(conflict, 'mine', 'Home PC');
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', 'mine');
    expect(s.toast).toHaveBeenCalledWith("Kept this phone's version");
  });

  it('shows the merge at once, applies it when the Undo window ends', async () => {
    vi.useFakeTimers();
    const s = setup();
    await s.choices.keepBoth(conflict);
    expect(s.editor.replace).toHaveBeenCalledWith('x\nc');
    expect(s.engine.resolve).not.toHaveBeenCalled();
    expect(s.toast).toHaveBeenCalledWith('Merged both', expect.objectContaining({ seconds: 5 }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', { body: 'x\nc', from: 'x\nb' });
    expect(s.merging.stop).toHaveBeenCalledWith('notes:n1');
  });

  it("puts this device's text back on Undo and resolves nothing", async () => {
    vi.useFakeTimers();
    const s = setup();
    await s.choices.keepBoth(conflict);
    const undo = s.toast.mock.calls[0]?.[1]?.undo as () => void;
    undo();
    expect(s.editor.replace).toHaveBeenLastCalledWith('x\nb');
    await vi.advanceTimersByTimeAsync(6000);
    expect(s.engine.resolve).not.toHaveBeenCalled();
  });
});
