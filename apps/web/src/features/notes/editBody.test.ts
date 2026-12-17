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
});
