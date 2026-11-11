import type { SyncConflict } from '@cache/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from '../../lib/toast';
import { getSyncEngine } from '../sync/syncInstance';
import { keepBoth, keepPicked, keepSide } from './conflictActions';
import { startMerging, stopMerging } from './conflictState';
import { findEditor, type OpenEditor } from './editorBus';
import { pickableKeys, splitPieces } from './splitPieces';

vi.mock('../sync/syncInstance', () => ({ getSyncEngine: vi.fn() }));
vi.mock('./editorBus', () => ({ findEditor: vi.fn() }));
vi.mock('./conflictState', () => ({ startMerging: vi.fn(), stopMerging: vi.fn() }));
vi.mock('../../lib/toast', () => ({ toast: vi.fn() }));
vi.mock('../notes/saveToast', () => ({
  failKind: vi.fn(() => 'transient'),
  toastSaveFailure: vi.fn(),
}));

const conflict = (over: Partial<SyncConflict> = {}): SyncConflict => ({
  table: 'notes',
  id: 'n1',
  mine: 'x\nb',
  theirs: 'a\nc',
  base: 'a\nb',
  theirsUpdatedAt: 'u2',
  editedBy: null,
  mineOffline: true,
  at: 't',
  ...over,
});

function fakeEditor(text: string) {
  const state = { text };
  const editor: OpenEditor = {
    read: vi.fn(() => state.text),
    replace: vi.fn((t: string) => void (state.text = t)),
    rebase: vi.fn(),
    flush: vi.fn(() => Promise.resolve()),
    focus: vi.fn(),
    close: vi.fn(),
  };
  return { state, editor };
}

function setup() {
  const order: string[] = [];
  const engine = {
    row: vi.fn(() => Promise.resolve({ body: 'x\nb' })),
    resolve: vi.fn(() => {
      order.push('resolve');
      return Promise.resolve('resolved');
    }),
  };
  vi.mocked(getSyncEngine).mockResolvedValue(engine as never);
  const fake = fakeEditor('x\nb');
  vi.mocked(fake.editor.flush).mockImplementation(() => {
    order.push('flush');
    return Promise.resolve();
  });
  const present = { open: true };
  vi.mocked(findEditor).mockImplementation(() => (present.open ? fake.editor : undefined));
  return { engine, order, present, ...fake };
}

/** The Undo callback the toast was given. */
const undo = (): (() => void) => {
  const options = vi.mocked(toast).mock.calls.at(-1)?.[1];
  if (!options?.undo) throw new Error('no Undo on the toast');
  return options.undo;
};

/** What the page listens for on window (pagehide), as the browser would keep it. */
let leaving: (() => void)[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  leaving = [];
  vi.stubGlobal('addEventListener', (_: string, fn: () => void) => leaving.push(fn));
  vi.stubGlobal('removeEventListener', () => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Keep both changes', () => {
  it('shows the result at once, and applies exactly it when the window ends', async () => {
    const s = setup();
    await keepBoth(conflict());
    expect(startMerging).toHaveBeenCalledWith('notes:n1');
    expect(s.editor.replace).toHaveBeenCalledWith('x\nc');
    expect(s.engine.resolve).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5000);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', { body: 'x\nc', from: 'x\nb' });
    expect(s.editor.rebase).toHaveBeenCalledWith({ updatedAt: 'u2', body: 'a\nc' });
    expect(stopMerging).toHaveBeenCalledWith('notes:n1');
    // the editor already shows it: it is not replaced a second time
    expect(s.editor.replace).toHaveBeenCalledTimes(1);
  });

  it('saves what was typed in the window first, and hands the engine the same shown text', async () => {
    const s = setup();
    await keepBoth(conflict());
    s.state.text = 'x\nc typed';
    s.order.length = 0;
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.order).toEqual(['flush', 'resolve']);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', { body: 'x\nc', from: 'x\nb' });
    expect(s.editor.replace).toHaveBeenCalledTimes(1);
  });

  it('still applies when the sheet was closed inside the window', async () => {
    const s = setup();
    await keepBoth(conflict());
    s.present.open = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', { body: 'x\nc', from: 'x\nb' });
    expect(stopMerging).toHaveBeenCalledWith('notes:n1');
  });

  it("Undo puts this computer's text back, brings the split back and applies nothing", async () => {
    const s = setup();
    await keepBoth(conflict());
    vi.mocked(stopMerging).mockClear();
    undo()();
    expect(s.editor.replace).toHaveBeenLastCalledWith('x\nb');
    expect(stopMerging).toHaveBeenCalledWith('notes:n1');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.engine.resolve).not.toHaveBeenCalled();
  });

  it('Undo with more typed keeps that text on top of the merge instead of returning to the split', async () => {
    const s = setup();
    await keepBoth(conflict());
    s.state.text = 'x\nc typed';
    undo()();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.editor.replace).toHaveBeenCalledTimes(1);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', {
      body: 'x\nc typed',
      from: 'x\nb',
    });
    expect(stopMerging).toHaveBeenCalledWith('notes:n1');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.engine.resolve).toHaveBeenCalledTimes(1);
  });

  it('a page that leaves with more typed resolves with that text too', async () => {
    const s = setup();
    await keepBoth(conflict());
    s.state.text = 'x\nc typed';
    leaving.forEach((fn) => fn());
    await vi.advanceTimersByTimeAsync(0);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', {
      body: 'x\nc typed',
      from: 'x\nb',
    });
  });

  it('applies what the editor shows, which can differ from the result in blank lines', async () => {
    const s = setup();
    vi.mocked(s.editor.replace).mockImplementation((t: string) => void (s.state.text = `${t}\n`));
    await keepBoth(conflict());
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', {
      body: 'x\nc\n',
      from: 'x\nb',
    });
  });

  it('Undo after the window ended does nothing', async () => {
    const s = setup();
    await keepBoth(conflict());
    const late = undo();
    await vi.advanceTimersByTimeAsync(5000);
    vi.mocked(stopMerging).mockClear();
    late();
    expect(stopMerging).not.toHaveBeenCalled();
    expect(s.engine.resolve).toHaveBeenCalledTimes(1);
  });

  it('a page that goes away inside the window leaves the conflict showing and applies nothing', async () => {
    const s = setup();
    await keepBoth(conflict());
    vi.mocked(stopMerging).mockClear();
    leaving.forEach((fn) => fn());
    expect(stopMerging).toHaveBeenCalledWith('notes:n1');
    expect(s.editor.replace).toHaveBeenLastCalledWith('x\nb');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.engine.resolve).not.toHaveBeenCalled();
  });

  it('is applied once however often it is clicked', async () => {
    const s = setup();
    await Promise.all([keepBoth(conflict()), keepBoth(conflict())]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.engine.resolve).toHaveBeenCalledTimes(1);
  });
});

describe('Keep selected', () => {
  it('shows and applies the picked text', async () => {
    const s = setup();
    const c = conflict();
    // this computer's change starts ticked; flipping its box leaves it out of the result
    const keys = pickableKeys(splitPieces('x\nb', c.theirs, c.base));
    await keepPicked(c, new Set([keys[0] as string, keys[1] as string]));
    expect(s.editor.replace).toHaveBeenCalledWith('a\nc');
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', { body: 'a\nc', from: 'x\nb' });
  });
});

describe("Keep this computer's", () => {
  it("applies the choice and puts the engine's text into the open editor when it differs", async () => {
    const s = setup();
    s.state.text = 'stale';
    await keepSide(conflict(), 'mine', null);
    expect(s.order).toEqual(['flush', 'resolve']);
    expect(s.engine.resolve).toHaveBeenCalledWith('notes', 'n1', 'mine');
    expect(s.editor.rebase).toHaveBeenCalled();
    expect(s.editor.replace).toHaveBeenCalledWith('resolved');
  });
});
