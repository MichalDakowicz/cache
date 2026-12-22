import { describe, expect, it, vi } from 'vitest';
import { releaseStaged } from '../images/stagedImages';
import { line, settle, setup, share } from './shareKit';

describe('pictures shared into a note', () => {
  it('become header lines in the order shared, over the text', async () => {
    const t = setup();
    t.card.arrive(share(['ok1', 'ok2'], 'Cabin\nfirst evening'));
    await t.card.idle();
    const [a, b] = t.card.view.get().pictures;
    expect(await t.card.save()).toBe(true);
    expect(t.notes[0]!.body).toBe(`${line(a!)}\n${line(b!)}\nCabin\nfirst evening`);
    expect(t.handed).toEqual([['ok1', 'ok2']]);
    expect(t.copies.size).toBe(0);
  });

  it('can be saved with no text at all', async () => {
    const t = setup();
    t.card.arrive(share(['ok1']));
    await t.card.idle();
    expect(await t.card.save()).toBe(true);
    expect(t.notes[0]!.body).toMatch(/^!\[\]\(cache-image:[0-9a-f-]+ "header"\)$/);
  });

  it('cannot be saved while one is still being kept', async () => {
    const t = setup();
    t.card.setOpen(false);
    t.card.arrive(share(['ok1'], 'words'));
    expect(t.card.view.get().busy).toBe(true);
    expect(await t.card.save()).toBe(false);
    expect(t.notes).toEqual([]);
  });

  it('writes nothing while the lock is in front, and keeps the share', async () => {
    const t = setup();
    t.card.setOpen(false);
    t.card.arrive(share(['ok1']));
    await settle();
    expect(t.copies.size + t.fs.files.size).toBe(0);
    t.card.setOpen(true);
    await t.card.idle();
    expect(t.card.view.get().pictures).toHaveLength(1);
  });

  it('skips the ones it cannot take and keeps the rest', async () => {
    const t = setup();
    t.card.arrive(share(['ok1', 'text', 'big', 'gone', 'ok2']));
    await t.card.idle();
    expect(t.card.view.get().pictures).toHaveLength(2);
    expect(t.said).toEqual(['unsupported', 'too-big', 'unsupported']);
    expect(t.closed).toEqual([]);
    expect(t.copies.size).toBe(0);
  });

  it('closes with the message when nothing usable is left', async () => {
    const t = setup();
    t.card.arrive(share(['big']));
    await t.card.idle();
    expect(t.closed).toEqual(['too-big']);
    const file = setup();
    file.card.arrive(share([], '', { refused: true }));
    expect(file.closed).toEqual(['unsupported']);
  });

  it('keeps the card for the text when every picture is refused', async () => {
    const t = setup();
    t.card.arrive(share(['text'], 'words'));
    await t.card.idle();
    expect(t.closed).toEqual([]);
  });

  it('leaves no note and no lost picture when the note cannot be queued', async () => {
    const createNote = vi.fn().mockRejectedValueOnce(new Error('no room'));
    const t = setup({ createNote });
    t.card.arrive(share(['ok1']));
    await t.card.idle();
    expect(await t.card.save()).toBe(false);
    expect(t.handed).toEqual([]);
    expect(t.card.view.get().pictures).toHaveLength(1);
    // the same note is tried again, with the same pictures
    createNote.mockResolvedValueOnce(undefined);
    expect(await t.card.save()).toBe(true);
    expect(createNote.mock.calls[1]).toEqual(createNote.mock.calls[0]);
  });

  it('leaves the pictures staged under the note when they cannot be handed over', async () => {
    const t = setup({ handOver: async () => Promise.reject(new Error('no pipeline')) });
    t.card.arrive(share(['ok1']));
    await t.card.idle();
    expect(await t.card.save()).toBe(true);
    const found = await t.staged.settle(new Set(), async () => true);
    expect(found.queue.map((p) => p.parent.id)).toEqual([t.notes[0]!.id]);
  });
});

describe('the sweep of a start while the card is open', () => {
  it('leaves what the card holds, and takes it once the app was killed', async () => {
    const t = setup();
    t.card.arrive(share(['ok1']));
    await t.card.idle();
    const size = t.fs.files.size;
    await t.staged.settle(new Set(), async () => false);
    expect(t.fs.files.size).toBe(size);
    t.card.view.get().pictures.forEach(releaseStaged);
    await t.staged.settle(new Set(), async () => false);
    expect(t.fs.files.size).toBe(0);
  });
});

describe('a second share, cancel and sign-out', () => {
  it('replaces an untouched card and deletes what it held', async () => {
    const t = setup();
    t.card.arrive(share(['ok1']));
    await t.card.idle();
    t.card.arrive(share(['ok2']));
    await t.card.idle();
    await settle();
    await t.card.save();
    expect(t.handed).toEqual([['ok2']]);
    expect(t.fs.files.size).toBe(0);
  });

  it('drops a picture that was still being kept when its card was replaced', async () => {
    const t = setup();
    t.card.arrive(share(['ok1']));
    await Promise.resolve();
    t.card.arrive(share(['ok2']));
    await t.card.idle();
    await settle();
    await t.card.save();
    expect(t.handed).toEqual([['ok2']]);
    expect(t.fs.files.size).toBe(0);
    expect(t.copies.size).toBe(0);
  });

  it('adds after what is there once the owner has typed', async () => {
    const t = setup();
    t.card.arrive(share(['ok1'], 'one'));
    await t.card.idle();
    t.card.type('mine');
    t.card.arrive(share(['ok2'], 'two'));
    await t.card.idle();
    await t.card.save();
    expect(t.handed).toEqual([['ok1', 'ok2']]);
    expect(t.notes[0]!.body.endsWith('\nmine\n\ntwo')).toBe(true);
  });

  it('leaves no file behind a cancel', async () => {
    const t = setup();
    t.card.arrive(share(['ok1', 'ok2']));
    await t.card.idle();
    t.card.dispose();
    await settle();
    expect(t.fs.files.size + t.copies.size).toBe(0);
  });

  it('keeps nothing of a picture that lands after a sign-out', async () => {
    const t = setup();
    t.card.arrive(share(['ok1']));
    t.signOut();
    await t.card.idle();
    t.card.dispose();
    await settle();
    expect(t.fs.files.size + t.copies.size).toBe(0);
  });
});
