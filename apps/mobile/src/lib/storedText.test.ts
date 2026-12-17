import { describe, expect, it, vi } from 'vitest';
import { setup } from './docSaveTestKit';
import { createSentTexts, judgeStored } from './storedText';

/** What an open doc does with `stored` while its editor shows `shown`. */
const judge = (saver: ReturnType<typeof setup>['saver'], stored: string, shown: string) =>
  judgeStored({
    same: stored === shown,
    changed: true,
    ours: saver.sent(stored),
    busy: saver.busy(),
  });

describe('a stored copy coming back to an open doc', () => {
  it('takes no copy of its own saves for another device, with several saves in flight', async () => {
    const { saver, block, release } = setup({ id: 'd1', initialBody: '# T\nabc' });
    block();
    saver.change('# T\nab');
    const first = saver.flush();
    saver.change('# T\na');
    const second = saver.flush();
    saver.change('# T\n');
    // the first write has started (its text may be in the local copy); the second waits for it
    await new Promise((r) => setTimeout(r, 0));
    expect(judge(saver, '# T\nab', '# T\n')).toBe('own');
    expect(judge(saver, '# T\nabc', '# T\n')).toBe('own');
    release();
    await first;
    await second;
    await saver.flush();
    expect(saver.busy()).toBe(false);
    // the view lags the writes: an older save of its own shows up after the last one is done
    expect(judge(saver, '# T\nab', '# T\n')).toBe('own');
    expect(judge(saver, '# T\na', '# T\n')).toBe('own');
    expect(judge(saver, '# T\n', '# T\n')).toBe('same');
    void saver.leave();
  });

  it('keeps an emptied body when an older save of its own comes back', async () => {
    const { saver } = setup({ id: 'd1', initialBody: '# T\nabc' });
    saver.change('# T\na');
    await saver.flush();
    saver.change('');
    await saver.flush();
    expect(judge(saver, '# T\na', '')).toBe('own');
    expect(judge(saver, '# T\nabc', '')).toBe('own');
    void saver.leave();
  });

  it('still shows another device text: kept while typing waits, taken when nothing does', async () => {
    const { saver, block, release } = setup({ id: 'd1', initialBody: '# T\nabc' });
    block();
    saver.change('# T\nab');
    const writing = saver.flush();
    await new Promise((r) => setTimeout(r, 0));
    expect(judge(saver, '# T\nabc other', '# T\nab')).toBe('elsewhere');
    release();
    await writing;
    expect(judge(saver, '# T\nabc other', '# T\nab')).toBe('take');
    void saver.leave();
  });

  it('forgets older texts once the stored copy caught up', () => {
    const sent = createSentTexts('a');
    sent.add('b');
    sent.add('c');
    expect(sent.has('a') && sent.has('b')).toBe(true);
    sent.settle('c');
    expect(sent.has('a') || sent.has('b')).toBe(false);
    expect(sent.has('c')).toBe(true);
  });

  it('shows a remote text equal to an older own save once a take reset the set', () => {
    const sent = createSentTexts('A');
    sent.add('B');
    const ours = (stored: string) => sent.has(stored);
    // the stored copy caught up with the editor's B, then another device wrote C and it is taken
    sent.settle('B');
    expect(judgeStored({ same: false, changed: true, ours: ours('C'), busy: false })).toBe('take');
    sent.settle('C');
    // another device (or an Undo) writes B again: not an echo of a save, the editor shows C
    expect(judgeStored({ same: false, changed: true, ours: ours('B'), busy: false })).toBe('take');
  });

  it('takes a failed write back out of the set, but keeps a text that was already there', () => {
    const sent = createSentTexts('A');
    const unsendB = sent.add('B');
    const unsendA = sent.add('A');
    unsendB();
    unsendA();
    expect(sent.has('B')).toBe(false);
    expect(sent.has('A')).toBe(true);
  });

  it('does not count a text of a failed save as its own', async () => {
    const { saver, deps } = setup({ id: 'd1', initialBody: 'A' });
    (deps.update as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('offline'));
    saver.change('B');
    await saver.flush();
    expect(saver.sent('B')).toBe(false);
    expect(saver.sent('A')).toBe(true);
    void saver.leave();
  });

  it('can settle once a flush finishes with the stored copy already caught up', async () => {
    const { saver, deps, block, release } = setup({ id: 'd1', initialBody: 'A' });
    block();
    saver.change('B');
    const writing = saver.flush();
    await new Promise((r) => setTimeout(r, 0));
    // the stored copy shows B while the write is still running: busy, so nothing settles yet
    expect(saver.busy()).toBe(true);
    expect(judge(saver, 'B', 'B')).toBe('same');
    expect(saver.sent('A')).toBe(true);
    release();
    await writing;
    // the saver tells the screen it is idle: the same check now settles the set
    expect(deps.idle).toHaveBeenCalled();
    expect(saver.busy()).toBe(false);
    saver.settleSent('B');
    expect(judge(saver, 'A', 'B')).toBe('take');
    void saver.leave();
  });
});
