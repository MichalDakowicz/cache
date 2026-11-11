import { describe, expect, it, vi } from 'vitest';
import { createHarness, harnessWithNote, permanentError, transientError } from './syncFake';

describe('no resurrection', () => {
  it('sends a delete after a create whose answer was lost', async () => {
    const s = createHarness();
    s.server.state.loseInsertAnswer = true;
    await s.engine.create('notes', { body: 'lands' }, 'n1');
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).not.toBeNull();
    expect(await s.engine.unsynced()).toBe(1);

    await s.engine.remove('notes', 'n1');
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toBeNull();
    expect(await s.engine.unsynced()).toBe(0);
  });

  it('still cancels a create that never left', async () => {
    const s = createHarness();
    await s.engine.create('notes', { body: 'never sent' }, 'n1');
    await s.engine.remove('notes', 'n1');
    expect(await s.engine.unsynced()).toBe(0);
    await s.engine.syncNow();
    expect(s.server.log).not.toContain('insert');
  });

  it('drops an update of a deleted row at enqueue', async () => {
    const s = await harnessWithNote('keep');
    await s.engine.remove('notes', 'n1');
    await s.engine.update('notes', 'n1', { body: 'zombie' });
    expect(await s.engine.unsynced()).toBe(1);
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toBeNull();
    await s.engine.update('notes', 'n1', { body: 'zombie again' });
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toBeNull();
    expect(await s.engine.unsynced()).toBe(0);
  });

  it('drops an update of a deleted row at push, even one queued by another tab', async () => {
    const s = await harnessWithNote('keep');
    await s.engine.remove('notes', 'n1');
    await s.engine.syncNow();
    await s.store.enqueue({
      table: 'notes',
      id: 'n1',
      kind: 'update',
      patch: { body: 'late' },
      baseUpdatedAt: 'x',
      baseBody: 'keep',
      at: 'now',
    });
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toBeNull();
    expect(await s.engine.unsynced()).toBe(0);
  });

  it('still re-creates a row that was deleted elsewhere', async () => {
    const s = await harnessWithNote('first');
    s.server.seed('notes', { id: 'n2', body: 'other' });
    await s.engine.pull();
    await s.engine.remove('notes', 'n2');
    await s.engine.update('notes', 'n1', { body: 'typed after' });
    s.server.rows.notes.delete('n1');
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')?.body).toBe('typed after');
    expect(s.server.get('notes', 'n2')).toBeNull();
  });

  it('lets a create with the same id clear the tombstone', async () => {
    const s = await harnessWithNote('keep');
    await s.engine.remove('notes', 'n1');
    await s.engine.syncNow();
    await s.engine.create('notes', { body: 'again' }, 'n1');
    await s.engine.update('notes', 'n1', { body: 'again and more' });
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')?.body).toBe('again and more');
  });
});

describe('a broken reference', () => {
  it('lands a doc whose source note is gone, without the link', async () => {
    const s = createHarness();
    await s.engine.create('docs', { body: '# Plan', from_note_id: 'ghost' }, 'd1');
    await s.engine.syncNow();
    expect(s.server.get('docs', 'd1')).toMatchObject({ body: '# Plan', from_note_id: null });
    expect(await s.engine.unsynced()).toBe(0);
    expect(s.engine.status().failing).toBe(false);
  });

  it('keeps the link when the note exists', async () => {
    const s = createHarness();
    s.server.seed('notes', { id: 'n1', body: 'source' });
    await s.engine.create('docs', { body: '# Plan', from_note_id: 'n1' }, 'd1');
    await s.engine.syncNow();
    expect(s.server.get('docs', 'd1')?.from_note_id).toBe('n1');
  });
});

describe('refused edits', () => {
  async function refused() {
    const s = createHarness();
    s.server.failNext(permanentError());
    await s.engine.create('notes', { body: 'refused once' }, 'n1');
    await s.engine.syncNow();
    expect((await s.store.getQueue())[0]?.state).toBe('parked-failed');
    return s;
  }

  it('retryFailed makes them ready again with fresh attempts', async () => {
    const s = await refused();
    await s.engine.retryFailed();
    expect((await s.store.getQueue())[0]).toMatchObject({ attempts: 0 });
    expect((await s.store.getQueue())[0]?.state).toBeUndefined();
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')?.body).toBe('refused once');
    expect(s.engine.status().failing).toBe(false);
  });

  it('start() tries them once', async () => {
    const s = await refused();
    s.engine.start();
    await vi.waitFor(() => expect(s.server.get('notes', 'n1')?.body).toBe('refused once'));
    s.engine.stop();
  });

  it('discard drops the edits and the conflict of one row', async () => {
    const s = await refused();
    await s.engine.discard('notes', 'n1');
    expect(await s.engine.unsynced()).toBe(0);
    expect(await s.engine.row('notes', 'n1')).toBeNull();
    expect(s.engine.status().failing).toBe(false);
  });

  it('discard falls back to the snapshot', async () => {
    const s = await harnessWithNote('a\nb');
    await s.engine.update('notes', 'n1', { body: 'x\nb' });
    s.server.external('notes', 'n1', { body: 'y\nb' });
    await s.engine.syncNow();
    expect(await s.engine.conflicts()).toHaveLength(1);
    await s.engine.discard('notes', 'n1');
    expect(await s.engine.conflicts()).toEqual([]);
    expect((await s.engine.row('notes', 'n1'))?.body).toBe('y\nb');
  });
});

describe('a stuck op', () => {
  it('does not stop other rows once it has failed three times', async () => {
    const s = createHarness();
    await s.engine.create('notes', { body: 'stuck' }, 'bad');
    await s.engine.create('notes', { body: 'fine' }, 'good');
    s.server.failNext(transientError(), 3);
    await s.engine.syncNow();
    await s.engine.syncNow();
    expect(s.server.get('notes', 'good')).toBeNull();
    await s.engine.syncNow();
    expect(s.server.get('notes', 'good')?.body).toBe('fine');
    expect(s.server.get('notes', 'bad')).toBeNull();
    expect(s.engine.status()).toMatchObject({ failing: true, pending: 1 });

    await s.engine.syncNow();
    expect(s.server.get('notes', 'bad')?.body).toBe('stuck');
  });
});

describe('reminders', () => {
  it('keeps the reminder when an unrelated line is merged in', async () => {
    const remind = '2030-01-01T09:00:00.000Z';
    const body = 'a\nb\nremind me tomorrow 9am\nc';
    const s = await harnessWithNote(body);
    await s.engine.update('notes', 'n1', { body: body.replace('a\n', 'A\n'), remind_at: remind });
    s.server.external('notes', 'n1', { body: body.replace('\nc', '\nC') });
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')).toMatchObject({
      body: 'A\nb\nremind me tomorrow 9am\nC',
      remind_at: remind,
    });
  });

  it('recomputes it when the reminder line itself changed', async () => {
    const s = await harnessWithNote('a\nremind me tomorrow 9am\nb\nc\nd');
    await s.engine.update('notes', 'n1', {
      body: 'a\nremind me in 3 days\nb\nc\nd',
      remind_at: '2030-01-01T09:00:00.000Z',
    });
    s.server.external('notes', 'n1', { body: 'a\nremind me tomorrow 9am\nb\nc\nD' });
    await s.engine.syncNow();
    const got = String(s.server.get('notes', 'n1')?.remind_at);
    expect(got).not.toBe('2030-01-01T09:00:00.000Z');
    expect(Date.parse(got)).toBeGreaterThan(Date.now());
  });
});

describe('tags', () => {
  it('retries tags that failed after a save', async () => {
    const s = await harnessWithNote('x');
    s.server.state.failTags = true;
    await s.engine.update('notes', 'n1', { body: 'x #t' });
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')?.body).toBe('x #t');
    expect(s.server.get('notes', 'n1')?.note_tags).toEqual([]);
    expect(await s.store.getMeta('tagsDirty')).toEqual([{ table: 'notes', id: 'n1' }]);

    s.server.state.failTags = false;
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')?.note_tags).toEqual([{ tags: { name: 't' } }]);
    expect(await s.store.getMeta('tagsDirty')).toEqual([]);
  });

  it('syncs tags when the server already holds the same text', async () => {
    const s = await harnessWithNote('one');
    await s.engine.update('notes', 'n1', { body: 'same #t' });
    s.server.external('notes', 'n1', { body: 'same #t' });
    await s.engine.syncNow();
    expect(s.server.get('notes', 'n1')?.note_tags).toEqual([{ tags: { name: 't' } }]);
  });
});
