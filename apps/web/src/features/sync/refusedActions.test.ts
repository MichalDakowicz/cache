import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpenEditor } from '../conflict/editorBus';
import { findEditor } from '../conflict/editorBus';
import { discardRow } from './refusedActions';
import { getSyncEngine } from './syncInstance';

vi.mock('./syncInstance', () => ({ getSyncEngine: vi.fn() }));
vi.mock('../conflict/editorBus', () => ({ findEditor: vi.fn() }));

const editor = (text: string): OpenEditor => ({
  read: vi.fn(() => text),
  replace: vi.fn(),
  rebase: vi.fn(),
  flush: vi.fn(() => Promise.resolve()),
  focus: vi.fn(),
  close: vi.fn(),
});

function setup(row: unknown, open: OpenEditor | undefined) {
  const engine = {
    discard: vi.fn(() => Promise.resolve()),
    row: vi.fn(() => Promise.resolve(row)),
  };
  vi.mocked(getSyncEngine).mockResolvedValue(engine as never);
  vi.mocked(findEditor).mockReturnValue(open);
  return engine;
}

beforeEach(() => vi.clearAllMocks());

describe('discardRow', () => {
  it('closes the editor of a refused create: the item never existed on the server', async () => {
    const open = editor('typed');
    const engine = setup(null, open);
    await discardRow('notes', 'n1');
    expect(engine.discard).toHaveBeenCalledWith('notes', 'n1');
    expect(open.close).toHaveBeenCalledOnce();
    expect(open.replace).not.toHaveBeenCalled();
  });

  it('puts the server version into an editor open on an item that exists', async () => {
    const open = editor('typed');
    const base = { updatedAt: 'u', body: 'server' };
    setup({ body: 'server', base }, open);
    await discardRow('docs', 'd1');
    expect(open.flush).toHaveBeenCalled();
    expect(open.rebase).toHaveBeenCalledWith(base);
    expect(open.replace).toHaveBeenCalledWith('server');
    expect(open.close).not.toHaveBeenCalled();
  });

  it('leaves an editor that already shows the server version alone', async () => {
    const open = editor('server');
    setup({ body: 'server', base: null }, open);
    await discardRow('docs', 'd1');
    expect(open.replace).not.toHaveBeenCalled();
  });

  it('works without an open editor', async () => {
    const engine = setup(null, undefined);
    await discardRow('notes', 'n1');
    expect(engine.discard).toHaveBeenCalledOnce();
  });
});
