import { describe, expect, it } from 'vitest';
import { createFolderWork } from '../src/folders';
import { createSyncEngine } from '../src/sync/engine';
import { createMemoryStore } from '../src/sync/memoryStore';
import { createWorkspaceWork } from '../src/workspaces';
import { createFakeServer } from './syncFake';

const AT = '2026-12-17T12:00:00.000Z';
const LATER = '2026-12-17T12:00:01.000Z';

function setup() {
  const store = createMemoryStore();
  const server = createFakeServer();
  const engine = createSyncEngine({ store, remote: server.remote });
  const folders = createFolderWork(async () => engine);
  const spaces = createWorkspaceWork(async () => engine);
  server.seed('workspaces', { id: 'main', name: 'Main', is_main: true });
  server.seed('workspaces', { id: 'school', name: 'School' });
  const folder = (id: string, parent_id: string | null, patch = {}) =>
    server.seed('folders', { id, workspace_id: 'school', parent_id, name: id, ...patch });
  folder('a', null);
  folder('b', 'a');
  return { store, engine, server, folders, spaces, folder };
}

describe('folder placement in queue order', () => {
  it.each(['notes', 'docs'] as const)(
    'sends a %s move after folder delete and Undo',
    async (table) => {
      const { store, engine, folders, server } = setup();
      await engine.pull();
      const draft = await engine.create(table, { body: 'draft', workspace_id: 'school' });
      await folders.remove('a', 'move');
      await folders.restore('a');
      await folders.moveItem(table, draft.id, { folder: 'a' });
      expect((await store.getQueue()).map((op) => [op.table, op.kind, op.patch.folder_id])).toEqual(
        [
          [table, 'create', undefined],
          ['folders', 'update', undefined],
          ['folders', 'update', undefined],
          [table, 'update', 'a'],
        ],
      );
      await engine.syncNow();
      expect(await engine.unsynced()).toBe(0);
      expect(server.get(table, draft.id)?.folder_id).toBe('a');
    },
  );

  it('keeps a doc move after workspace delete and Undo when the previous op is an update', async () => {
    const { store, server, engine, folders, spaces } = setup();
    server.seed('docs', { id: 'd', workspace_id: 'school', folder_id: 'a' });
    await engine.pull();
    await folders.moveItem('docs', 'd', { workspace: 'main' });
    await spaces.remove('school', 'move');
    await spaces.restore('school');
    const target = await folders.create('school', null, 'New');
    await folders.moveItem('docs', 'd', { folder: target.id });
    const moves = (await store.getQueue()).filter((op) => op.table === 'docs');
    expect(moves.map((op) => op.patch.folder_id)).toEqual([null, target.id]);
    await engine.syncNow();
    expect(server.get('docs', 'd')).toMatchObject({ workspace_id: 'school', folder_id: target.id });
  });

  it('keeps subtree contents in Trash through folder Undo and puts an item back only when restored', async () => {
    const { engine, folders, server } = setup();
    server.seed('notes', { id: 'n', workspace_id: 'school', folder_id: 'b' });
    await engine.pull();
    const doc = await engine.create('docs', { body: 'offline', folder_id: 'b' });
    await folders.remove('a', 'trash');
    await folders.restore('a');
    expect((await folders.list()).map((f) => f.id)).toEqual(['a', 'b']);
    expect(await engine.row('notes', 'n')).toMatchObject({
      folder_id: 'b',
      trashed_at: expect.any(String),
    });
    expect(await engine.row('docs', doc.id)).toMatchObject({
      folder_id: 'b',
      trashed_at: expect.any(String),
    });
    await engine.update('docs', doc.id, { trashed_at: null });
    expect(await engine.row('docs', doc.id)).toMatchObject({ folder_id: 'b', trashed_at: null });
    expect(await engine.row('notes', 'n')).toMatchObject({ trashed_at: expect.any(String) });
  });

  it('keeps moved contents one level up through folder Undo', async () => {
    const { engine, folders, server } = setup();
    server.seed('notes', { id: 'n', workspace_id: 'school', folder_id: 'b' });
    server.seed('docs', { id: 'd', workspace_id: 'school', folder_id: 'b' });
    await engine.pull();
    await folders.remove('b', 'move');
    await folders.restore('b');
    expect(await engine.row('folders', 'b')).toMatchObject({ parent_id: 'a', deleted_at: null });
    expect(await engine.row('notes', 'n')).toMatchObject({ folder_id: 'a', trashed_at: null });
    expect(await engine.row('docs', 'd')).toMatchObject({ folder_id: 'a', trashed_at: null });
    await engine.syncNow();
    expect(server.get('notes', 'n')?.folder_id).toBe('a');
    expect(server.get('docs', 'd')?.folder_id).toBe('a');
  });

  it('keeps the original tree in Main after workspace move and Undo', async () => {
    const { engine, folders, spaces, server, folder } = setup();
    folder('old', 'a', { deleted_at: AT, deleted_contents: 'move' });
    server.seed('notes', { id: 'n', workspace_id: 'school', folder_id: 'b' });
    await engine.pull();
    await spaces.remove('school', 'move');
    await spaces.restore('school');
    const target = await folders.create('school', null, 'New');
    expect(await engine.row('folders', 'a')).toMatchObject({ workspace_id: 'main' });
    expect(await engine.row('folders', 'b')).toMatchObject({
      workspace_id: 'main',
      parent_id: 'a',
    });
    expect(await engine.row('folders', 'old')).toMatchObject({
      workspace_id: 'main',
      deleted_at: AT,
    });
    expect(await engine.row('notes', 'n')).toMatchObject({ workspace_id: 'main', folder_id: 'b' });
    await expect(folders.move('a', target.id)).rejects.toThrow('A folder stays in its workspace');
  });

  it('restores workspace folders and leaves their contents in Trash', async () => {
    const { engine, folders, spaces, server, folder } = setup();
    folder('old', 'a', { deleted_at: AT, deleted_contents: 'trash' });
    server.seed('docs', { id: 'd', workspace_id: 'school', folder_id: 'b' });
    await engine.pull();
    await spaces.remove('school', 'trash');
    expect(await folders.list()).toEqual([]);
    await spaces.restore('school');
    expect((await folders.list()).map((f) => f.id)).toEqual(['a', 'b']);
    expect(await engine.row('docs', 'd')).toMatchObject({
      folder_id: 'b',
      trashed_at: expect.any(String),
    });
  });

  it('restores a trashed item to its nearest live ancestor in the workspace that moved there', async () => {
    const { engine, folders, spaces, server } = setup();
    server.seed('notes', { id: 'n', workspace_id: 'school', folder_id: 'b', trashed_at: AT });
    await engine.pull();
    await folders.remove('b', 'trash');
    await spaces.remove('school', 'move');
    await spaces.restore('school');
    expect(await engine.row('notes', 'n')).toMatchObject({
      workspace_id: 'school',
      folder_id: 'b',
    });
    await engine.update('notes', 'n', { trashed_at: null });
    expect(await engine.row('notes', 'n')).toMatchObject({
      workspace_id: 'main',
      folder_id: 'a',
      trashed_at: null,
    });
  });

  it('keeps the first delete stamp and mode from another tab and traverses deleted branches', async () => {
    const { store, engine, folders, server, folder } = setup();
    folder('old', 'a', { deleted_at: 'earlier', deleted_contents: 'move' });
    folder('hidden', 'old');
    server.seed('notes', { id: 'n', workspace_id: 'school', folder_id: 'hidden' });
    await engine.pull();
    const otherTab = createSyncEngine({ store, remote: server.remote });
    await engine.update('folders', 'a', { deleted_at: AT, deleted_contents: 'trash' });
    await otherTab.update('folders', 'a', { deleted_at: LATER, deleted_contents: 'move' });
    expect(await engine.row('folders', 'a')).toMatchObject({
      deleted_at: AT,
      deleted_contents: 'trash',
    });
    expect(await engine.row('folders', 'hidden')).toMatchObject({
      deleted_at: AT,
      deleted_contents: 'trash',
    });
    expect(await engine.row('notes', 'n')).toMatchObject({ trashed_at: AT, folder_id: 'hidden' });
    await folders.restore('a');
    expect((await folders.list()).map((f) => f.id)).toEqual(['a', 'b']);
    expect(await engine.row('folders', 'old')).toMatchObject({ deleted_at: 'earlier' });
  });

  it('does not revive a trashed child with a matching timestamp when undoing a move delete', async () => {
    const { engine, folders, folder } = setup();
    folder('a', null, { deleted_at: AT, deleted_contents: 'move' });
    folder('b', 'a', { deleted_at: AT, deleted_contents: 'trash' });
    await engine.pull();
    await folders.restore('a');
    expect((await folders.list()).map((f) => f.id)).toEqual(['a']);
  });
});
