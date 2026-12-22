import { afterEach, describe, expect, it, vi } from 'vitest';
import { COPY_TIMEOUT_MS } from './shareIntake';
import { settle, setup, share } from './shareKit';

afterEach(() => void vi.useRealTimers());

/** A save that waits to be let through or failed. */
function slowSave() {
  let done!: () => void;
  let fail!: (e: Error) => void;
  const createNote = vi.fn(
    () =>
      new Promise<void>((resolve, reject) => {
        done = resolve;
        fail = reject;
      }),
  );
  return { createNote, done: () => done(), fail: () => fail(new Error('no room')) };
}

describe('while a note is being saved', () => {
  it('takes no typing, which the note would not hold', async () => {
    const save = slowSave();
    const t = setup({ createNote: save.createNote });
    t.card.arrive(share([], 'words'));
    const saved = t.card.save();
    t.card.type('words and more');
    expect(t.card.view.get().text).toBe('words');
    save.done();
    expect(await saved).toBe(true);
  });

  it('saves once however often Save is pressed', async () => {
    const save = slowSave();
    const t = setup({ createNote: save.createNote });
    t.card.arrive(share([], 'words'));
    const first = t.card.save();
    expect(await t.card.save()).toBe(false);
    save.done();
    await first;
    expect(await t.card.save()).toBe(false);
    expect(save.createNote).toHaveBeenCalledTimes(1);
  });

  it('keeps the first card when the save fails, and adds the share that came', async () => {
    const save = slowSave();
    const saveFailed = vi.fn();
    const t = setup({ createNote: save.createNote, saveFailed });
    t.card.arrive(share(['ok1'], 'first'));
    await t.card.idle();
    const saved = t.card.save();
    t.card.arrive(share(['ok2'], 'second'));
    save.fail();
    expect(await saved).toBe(false);
    expect(saveFailed).toHaveBeenCalledTimes(1);
    await t.card.idle();
    expect(t.card.view.get().text).toBe('first\n\nsecond');
    expect(t.card.view.get().pictures).toHaveLength(2);
    // typed text of the failed card is kept the same way
    expect(t.draft.read()?.card?.text).toBe('first\n\nsecond');
  });

  it('gives a share that came meanwhile its own card after a good save', async () => {
    const save = slowSave();
    const t = setup({ createNote: save.createNote });
    t.card.arrive(share(['ok1'], 'first'));
    await t.card.idle();
    t.card.type('mine');
    const saved = t.card.save();
    t.card.arrive(share(['ok2'], 'second'));
    save.done();
    expect(await saved).toBe(false);
    await t.card.idle();
    expect(t.handed).toEqual([['ok1']]);
    expect(t.card.view.get()).toMatchObject({ text: 'second', round: 1, saving: false });
    expect(t.card.view.get().pictures).toHaveLength(1);
  });

  it('keeps a picture-only card whose save failed when another share comes', async () => {
    for (const when of ['during', 'after']) {
      const save = slowSave();
      const t = setup({ createNote: save.createNote });
      t.card.arrive(share(['ok1']));
      await t.card.idle();
      const saved = t.card.save();
      if (when === 'during') t.card.arrive(share(['ok2']));
      save.fail();
      await saved;
      if (when === 'after') t.card.arrive(share(['ok2']));
      await t.card.idle();
      expect(t.card.view.get().pictures).toHaveLength(2);
    }
  });

  it('never writes the card back once its note exists', async () => {
    let handedOver!: () => void;
    const t = setup({ handOver: () => new Promise<void>((r) => (handedOver = r)) });
    t.card.arrive(share([], 'words'));
    const saved = t.card.save();
    await settle();
    t.card.type('one key too many');
    t.lock();
    t.unlock();
    expect(t.draft.read()?.card).toBeNull();
    handedOver();
    await saved;
  });

  it('keeps the pictures of the note being saved through a cancel or sign-out', async () => {
    const save = slowSave();
    const t = setup({ createNote: save.createNote });
    t.card.arrive(share(['ok1']));
    await t.card.idle();
    const saved = t.card.save();
    t.card.dispose();
    save.done();
    await saved;
    expect(t.handed).toEqual([['ok1']]);
  });
});

describe('a card that is over', () => {
  it('gives the next share a new note', async () => {
    const t = setup();
    t.card.arrive(share([], 'first'));
    await t.card.save();
    t.card.type('late keystroke');
    t.card.arrive(share([], 'second'));
    expect(t.card.view.get()).toMatchObject({ text: 'second', round: 1 });
    await t.card.save();
    expect(t.notes[1]!.id).not.toBe(t.notes[0]!.id);
  });

  it('says nothing about a copy that failed for the card it replaced', async () => {
    let answer!: (v: null) => void;
    const t = setup({
      copy: (address) =>
        address === 'slow' ? new Promise((r) => (answer = r)) : Promise.resolve(null),
    });
    t.card.arrive(share(['slow']));
    await settle();
    t.card.arrive(share([], 'new words'));
    answer(null);
    await settle();
    expect(t.said).toEqual([]);
  });
});

describe('the lock', () => {
  it('is asked before every picture, not only the first', async () => {
    const copy = vi.fn(async (address: string) => {
      t.lock();
      return { uri: address, size: 3, name: address };
    });
    const t = setup({ copy });
    t.card.arrive(share(['ok1', 'ok2']));
    await settle();
    expect(copy).toHaveBeenCalledTimes(1);
  });

  it('writes and copies nothing of a share that arrives after it fell', async () => {
    const copy = vi.fn(async (a: string) => ({ uri: a, size: 3, name: a }));
    const t = setup({ copy });
    t.card.arrive(share([], 'before'));
    t.lock();
    t.card.arrive(share(['ok1'], 'behind'));
    await settle();
    expect(JSON.stringify(t.draft.read())).not.toContain('behind');
    expect(copy).not.toHaveBeenCalled();
    t.unlock();
    await t.card.idle();
    expect(t.draft.read()?.card).toMatchObject({ text: 'behind', pictures: [{}] });
  });

  it('holds the message about a picture that failed behind it', async () => {
    let answer!: (v: { tooBig: true }) => void;
    const t = setup({ copy: () => new Promise((r) => (answer = r)) });
    t.card.arrive(share(['big'], 'words'));
    await settle();
    t.lock();
    answer({ tooBig: true });
    await t.card.idle();
    expect(t.said).toEqual([]);
    t.unlock();
    await settle();
    expect(t.said).toEqual(['too-big']);
  });

  it('never copies for a card that was replaced behind it', async () => {
    const copy = vi.fn(async (a: string) => ({ uri: a, size: 3, name: a }));
    const t = setup({ copy });
    t.lock();
    t.card.arrive(share(['ok1']));
    t.card.arrive(share(['ok2']));
    t.unlock();
    await t.card.idle();
    await settle();
    expect(copy.mock.calls.map((c) => c[0])).toEqual(['ok2']);
  });

  it('holds a message about refused pictures until the card is open', async () => {
    const t = setup();
    t.lock();
    t.card.arrive(share([], 'words', { refused: true }));
    expect(t.said).toEqual([]);
    t.unlock();
    await settle();
    expect(t.said).toEqual(['unsupported']);
  });
});

describe('a mixed share', () => {
  it('says so when some of its pictures were refused', async () => {
    const t = setup();
    t.card.arrive(share(['ok1'], '', { refused: true }));
    await t.card.idle();
    expect(t.said).toEqual(['unsupported']);
  });

  it('says so when only its text is left', () => {
    const t = setup();
    t.card.arrive(share([], 'words', { refused: true }));
    expect(t.said).toEqual(['unsupported']);
  });
});

describe('a picture that is dropped', () => {
  it('is left to the sweep when its files could not be deleted', async () => {
    const t = setup({ discard: () => Promise.reject(new Error('stuck')) });
    t.card.arrive(share(['ok1']));
    await t.card.idle();
    t.card.dispose();
    await settle();
    await t.staged.settle(new Set(), async () => false);
    expect(t.fs.files.size).toBe(0);
  });
});

describe('a sender that never answers', () => {
  it('is given up on, and what it sends late is deleted', async () => {
    vi.useFakeTimers();
    let answer!: (v: { uri: string; size: number; name: null }) => void;
    const deleteFile = vi.fn();
    const t = setup({ copy: () => new Promise((r) => (answer = r)), deleteFile });
    t.card.arrive(share(['stuck'], 'words'));
    await vi.advanceTimersByTimeAsync(COPY_TIMEOUT_MS - 1);
    expect(t.card.view.get().busy).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.card.view.get().busy).toBe(false);
    expect(t.said).toEqual(['unsupported']);
    answer({ uri: 'late', size: 1, name: null });
    await vi.advanceTimersByTimeAsync(0);
    expect(deleteFile).toHaveBeenCalledWith('late');
  });
});
