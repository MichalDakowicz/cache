import { describe, expect, it } from 'vitest';
import { releaseStaged } from '../images/stagedImages';
import { draftStore, fakeFs, launch, replay, setup, settle, share } from './shareKit';

/** A first run, then a new controller over the same files and draft, as after a killed process. */
function killed(run: ReturnType<typeof setup>) {
  run.card.view.get().pictures.forEach(releaseStaged);
  return setup({ draft: run.draft }, run.fs);
}

describe('a card that waited through a killed process', () => {
  it('comes back with what was typed and the pictures it held', async () => {
    const a = setup();
    a.card.arrive(launch(['ok1'], 'shared'));
    await a.card.idle();
    a.card.type('shared, typed more');
    const [picture] = a.card.view.get().pictures;
    const b = killed(a);
    b.card.arrive(replay(['ok1'], 'shared'));
    await settle();
    expect(b.card.view.get()).toMatchObject({ text: 'shared, typed more', pictures: [picture] });
    expect(await b.card.save()).toBe(true);
    expect(b.notes).toHaveLength(1);
    expect(b.handed).toEqual([['ok1']]);
  });

  it('shows the share that replaced the first one, not the first', () => {
    const a = setup();
    a.card.arrive(launch([], 'A'));
    a.card.arrive(share([], 'B'));
    const b = killed(a);
    b.card.arrive(replay([], 'A'));
    expect(b.card.view.get().text).toBe('B');
  });

  it('does not bring back a share replaced behind the lock', () => {
    const draft = draftStore();
    const a = setup({ draft });
    a.card.arrive(launch([], 'A'));
    a.lock();
    a.card.arrive(share([], 'B'));
    expect(draft.read()?.card).toBeNull();
    const b = setup({ draft });
    b.card.arrive(replay([], 'A'));
    expect(b.finished.count).toBe(1);
    expect(b.card.view.get().text).toBe('');
  });

  it('keeps typed text when a newer share comes behind the lock', () => {
    const a = setup();
    a.card.arrive(launch([], 'A'));
    a.card.type('typed');
    a.lock();
    a.card.arrive(share([], 'B'));
    const b = killed(a);
    b.card.arrive(replay([], 'A'));
    expect(b.card.view.get().text).toBe('typed');
  });

  it('writes nothing while locked, and takes the share again after a kill there', () => {
    const draft = draftStore();
    const a = setup({ draft });
    a.lock();
    a.card.arrive(launch([], 'behind the lock'));
    expect(draft.read()).toBeNull();
    const b = setup({ draft });
    b.card.arrive(replay([], 'behind the lock'));
    expect(b.card.view.get().text).toBe('behind the lock');
  });

  it('takes every picture again when killed while still copying the first share', async () => {
    const draft = draftStore();
    const a = setup({ draft, copy: () => new Promise(() => undefined) });
    a.card.arrive(launch(['ok1', 'ok2']));
    await settle();
    const b = setup({ draft });
    b.card.arrive(replay(['ok1', 'ok2']));
    await b.card.idle();
    expect(b.card.view.get().pictures).toHaveLength(2);
  });

  it('never returns once saved or cancelled', async () => {
    for (const end of ['save', 'dispose'] as const) {
      const a = setup();
      a.card.arrive(launch([], 'words'));
      await a.card[end]();
      const b = killed(a);
      b.card.arrive(replay([], 'words'));
      expect([b.finished.count, b.card.view.get().text]).toEqual([1, '']);
    }
  });

  it('never returns when its note was queued before the draft was cleared', async () => {
    const a = setup();
    a.card.arrive(launch(['ok1'], 'words'));
    await a.card.idle();
    a.card.view.get().pictures.forEach(releaseStaged);
    const b = setup({ draft: a.draft, noteExists: async () => true }, a.fs);
    b.card.arrive(replay(['ok1'], 'words'));
    await settle();
    expect(b.finished.count).toBe(1);
    expect(b.draft.read()?.card).toBeNull();
    // left to Cache's start: handed over twice, the second finds no files and takes the lines out
    expect(b.handed).toEqual([]);
    const { queue } = await b.staged.settle(new Set(), async () => true);
    expect(queue).toHaveLength(1);
  });

  it('gives a share that arrives before a saved card is found out a card of its own', async () => {
    const a = setup();
    a.card.arrive(launch(['ok1'], 'saved'));
    await a.card.idle();
    a.card.view.get().pictures.forEach(releaseStaged);
    let answer!: (exists: boolean) => void;
    const noteExists = () => new Promise<boolean>((r) => (answer = r));
    const b = setup({ draft: a.draft, noteExists }, a.fs);
    b.card.arrive(launch([], 'new words', { token: 'w2' }));
    expect(await b.card.save()).toBe(false);
    b.card.type('typed on the saved card');
    answer(true);
    await settle();
    expect(b.card.view.get()).toMatchObject({ text: 'new words', pictures: [], saving: false });
    expect(b.draft.read()?.card?.text).toBe('new words');
    expect([b.finished.count, b.notes, b.handed]).toEqual([0, [], []]);
  });

  it('keeps the stored card when its note cannot be looked up', async () => {
    const a = setup();
    a.card.arrive(launch([], 'A'));
    a.card.type('typed');
    const noteExists = () => Promise.reject(new Error('no copy'));
    const b = setup({ draft: a.draft, noteExists });
    b.card.arrive(launch([], 'C', { token: 'w2' }));
    await settle();
    expect(b.card.view.get()).toMatchObject({ text: 'typed\n\nC', saving: false });
  });

  it('takes every picture again when the share that replaced a stored card was still copying', async () => {
    const a = setup();
    a.card.arrive(launch([], 'old'));
    const copy = async (address: string) =>
      address === 'ok1' ? { uri: address, size: 3, name: address } : new Promise<null>(() => null);
    const b = setup({ draft: a.draft, copy });
    b.card.arrive(launch(['ok1', 'ok2'], '', { token: 'w2' }));
    await settle();
    await settle();
    expect(b.card.view.get().pictures).toHaveLength(1);
    const c = killed(b);
    c.card.arrive(replay(['ok1', 'ok2'], '', { token: 'w2' }));
    await settle();
    await c.card.idle();
    expect(c.card.view.get().pictures).toHaveLength(2);
  });

  it('keeps typed text for the next share when its window was thrown away', async () => {
    const a = setup();
    a.card.arrive(launch([], 'A'));
    a.card.type('typed');
    const b = killed(a);
    b.card.arrive(launch([], 'C', { token: 'w2' }));
    await settle();
    expect(b.card.view.get().text).toBe('typed\n\nC');
  });

  it('takes a new window share that was still behind the lock', () => {
    const draft = draftStore();
    const a = setup({ draft });
    a.card.arrive(launch([], 'old'));
    a.card.dispose();
    const b = setup({ draft });
    b.card.arrive(replay([], 'new window', { token: 'w2' }));
    expect(b.card.view.get().text).toBe('new window');
  });

  it('leaves the pictures of a waiting card to the start sweep, and no others', async () => {
    const fs = fakeFs();
    const a = setup({}, fs);
    a.card.arrive(launch(['ok1']));
    await a.card.idle();
    const ids = a.card.view.get().pictures;
    ids.forEach(releaseStaged);
    const size = fs.files.size;
    await a.staged.settle(new Set(), async () => false, new Set(ids));
    expect(fs.files.size).toBe(size);
    await a.staged.settle(new Set(), async () => false);
    expect(fs.files.size).toBe(0);
  });
});

describe('a window Android builds again in the same run', () => {
  it('keeps the card as it is', () => {
    const t = setup();
    t.card.arrive(launch([], 'shared'));
    t.card.type('typed');
    t.lock();
    t.unlock();
    t.card.arrive(replay([], 'shared'));
    expect(t.card.view.get().text).toBe('typed');
    expect(t.finished.count).toBe(0);
  });
});
