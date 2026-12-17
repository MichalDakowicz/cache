// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { removeImage, serializeImageToken } from '@cache/core';
import * as bus from '../conflict/editorBus';
import { docSavers } from '../docs/docSavers';
import { readRow, updateRow } from '../sync/writes';
import { editBody } from './editBody';
import { noteSavers } from './noteSavers';

vi.mock('../sync/writes', () => ({ readRow: vi.fn(), updateRow: vi.fn() }));

const id = '00000001-0000-4000-8000-000000000000';
const line = serializeImageToken({ id, place: 'text', caption: '' });
const drop = (body: string) => removeImage(body, id);

beforeEach(() => vi.resetAllMocks());

describe('editBody', () => {
  it('changes the row as it is now, not as the caller last saw it', async () => {
    vi.mocked(readRow).mockResolvedValue({ body: `typed later\n${line}` } as never);
    await editBody('notes', 'n1', drop);
    expect(updateRow).toHaveBeenCalledWith('notes', 'n1', { body: 'typed later' });
  });

  it('goes through an open editor, so its own text is kept', async () => {
    const replace = vi.fn();
    vi.spyOn(bus, 'findEditor').mockReturnValue({
      read: () => `typing\n${line}`,
      replace,
    } as never);
    const saver = { peek: () => 'x', set: vi.fn(), flush: vi.fn(async () => undefined) };
    vi.spyOn(noteSavers, 'find').mockReturnValue(saver as never);
    await editBody('notes', 'n1', drop);
    expect(replace).toHaveBeenCalledWith('typing');
    expect(saver.set).toHaveBeenCalledWith('typing');
    expect(updateRow).not.toHaveBeenCalled();
  });

  it('uses the unsaved text of a closed doc', async () => {
    vi.spyOn(bus, 'findEditor').mockReturnValue(undefined);
    const saver = {
      peek: () => `unsaved\n${line}`,
      set: vi.fn(),
      flush: vi.fn(async () => undefined),
    };
    vi.spyOn(docSavers, 'find').mockReturnValue(saver as never);
    await editBody('docs', 'd1', drop);
    expect(saver.set).toHaveBeenCalledWith('unsaved');
    expect(readRow).not.toHaveBeenCalled();
  });

  it('runs two late changes to one row one after the other', async () => {
    vi.spyOn(bus, 'findEditor').mockReturnValue(undefined);
    vi.spyOn(noteSavers, 'find').mockReturnValue(undefined);
    let body = 'a';
    vi.mocked(readRow).mockImplementation(async () => ({ body }) as never);
    vi.mocked(updateRow).mockImplementation(async (_t, _i, patch) => {
      body = (patch as { body: string }).body;
    });
    await Promise.all([
      editBody('notes', 'n9', (b) => `${b}1`),
      editBody('notes', 'n9', (b) => `${b}2`),
    ]);
    expect(body).toBe('a12');
  });

  it('goes through an editor that opened while the row was being read', async () => {
    const find = vi.spyOn(bus, 'findEditor').mockReturnValue(undefined);
    vi.spyOn(noteSavers, 'find').mockReturnValue(undefined);
    const swap = vi.fn();
    vi.mocked(readRow).mockImplementation(async () => {
      find.mockReturnValue({ read: () => 'typed', swap, flush: vi.fn() } as never);
      return { body: 'old' } as never;
    });
    await editBody('notes', 'n8', (b) => `${b}!`);
    expect(swap).toHaveBeenCalledWith('typed!');
    expect(updateRow).not.toHaveBeenCalled();
  });
});
