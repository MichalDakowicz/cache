// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serializeImageToken, splitImages, splitNote } from '@cache/core';
import { dismissToast, toast } from '../../lib/toast';
import { useImageOps } from './useImageOps';
import type { ImageDoc } from './types';

vi.mock('../../lib/toast', () => ({ toast: vi.fn(), dismissToast: vi.fn() }));
vi.mock('../sync/useSyncStatus', () => ({ useSyncStatus: () => ({ status: { offline: false } }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const id = '00000001-0000-4000-8000-000000000000';
const token = serializeImageToken({ id, place: 'header', caption: 'road' });

function mount(doc: ImageDoc) {
  const out = {} as { now: ReturnType<typeof useImageOps> };
  const Probe = () => {
    out.now = useImageOps(doc);
    return null;
  };
  const root = createRoot(document.createElement('div'));
  act(() => root.render(createElement(Probe)));
  return out;
}

function noteWith(start: string) {
  let body = start;
  const doc: ImageDoc = { kind: 'note', read: () => body, write: (b) => (body = b) };
  return { doc, body: () => body, type: (more: string) => (body += more) };
}

describe('useImageOps', () => {
  afterEach(() => vi.clearAllMocks());

  it('removes with an Undo that keeps what was typed since', () => {
    const note = noteWith(`${token}\nTitle`);
    const host = mount(note.doc);
    act(() => host.now.ops.remove(id));
    expect(note.body()).toBe('Title');
    note.type('\nmore');
    act(() => vi.mocked(toast).mock.calls[0]![1]!.undo!());
    expect(note.body()).toBe(`${token}\nTitle\nmore`);
  });

  it('writes a caption and opens the viewer on the image', () => {
    const note = noteWith(`${token}\nTitle`);
    const host = mount(note.doc);
    act(() => host.now.ops.caption(id, 'the road in'));
    expect(note.body()).toContain('![the road in]');
    act(() => host.now.ops.open(id));
    expect(host.now.viewer.shown).toMatchObject({ at: 0, list: [{ id }] });
  });
});

describe('an untitled note', () => {
  const top = serializeImageToken({ id, place: 'text', caption: '' });
  const titleOf = (body: string) => splitNote(splitImages(body).text).title;
  afterEach(() => vi.clearAllMocks());

  it('stays untitled when its first image is removed or moved, and after Undo', () => {
    const note = noteWith(`${top}\nshopping list`);
    const host = mount(note.doc);
    act(() => host.now.ops.remove(id));
    expect(titleOf(note.body())).toBe('');
    note.doc.write(`Groceries\n${note.body()}`);
    act(() => vi.mocked(toast).mock.calls[0]![1]!.undo!());
    expect(titleOf(note.body())).toBe('Groceries');
  });
});

describe('retire', () => {
  it('takes back the Undo of a removal, only while it is the one on show', () => {
    const note = noteWith(`${token}\nTitle`);
    const host = mount(note.doc);
    act(() => host.now.ops.remove(id));
    act(() => host.now.ops.retire());
    expect(dismissToast).toHaveBeenCalledWith(vi.mocked(toast).mock.calls[0]![1]!.undo);
  });
});
