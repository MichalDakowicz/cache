import { describe, expect, it, vi } from 'vitest';
import { imageEdits } from './imageEdits';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const line = (id: string, place = '', caption = '') =>
  `![${caption}](cache-image:${id}${place ? ` "${place}"` : ''})`;

function host(start: string, kind: 'note' | 'doc' = 'note') {
  let body = start;
  const said: { text: string; undo: () => void }[] = [];
  const fail = vi.fn();
  const edits = imageEdits({
    kind,
    read: () => body,
    write: async (change) => {
      body = change(body);
    },
    say: (text, { undo }) => said.push({ text, undo }),
    unsay: (undo) =>
      said.splice(
        said.findIndex((s) => s.undo === undo),
        1,
      ),
    fail,
  });
  return { edits, said, fail, body: () => body, set: (next: string) => (body = next) };
}

describe('image edits', () => {
  it('moves an image to a header, and into the text at its top', async () => {
    const h = host(`Title\n\nhello\n${line(A)}`);
    await h.edits.place(A, 'header');
    expect(h.body()).toBe(`${line(A, 'header')}\nTitle\n\nhello`);
    await h.edits.place(A, 'text');
    expect(h.body()).toBe(`Title\n${line(A)}\n\nhello`);
  });

  it('puts an image moved into the text of a doc at its top', async () => {
    const h = host(`${line(A, 'header')}\n# Title\nhello`, 'doc');
    await h.edits.place(A, 'text');
    expect(h.body()).toBe(`${line(A)}\n# Title\nhello`);
  });

  it('sets a caption', async () => {
    const h = host(line(A));
    await h.edits.caption(A, 'The road in');
    expect(h.body()).toBe(line(A, '', 'The road in'));
  });

  it('removes with an Undo that still works after other edits and after leaving the note', async () => {
    const h = host(`one\n${line(A)}\n${line(B)}\ntwo`);
    expect(h.edits.remove(A)).toBe(true);
    await Promise.resolve();
    expect(h.body()).toBe(`one\n${line(B)}\ntwo`);
    expect(h.said.map((s) => s.text)).toEqual(['Image removed']);
    // the note changed meanwhile (typing, the viewer closed, the screen left)
    h.set(`one!\n${line(B)}\ntwo`);
    h.said[0]?.undo();
    await Promise.resolve();
    expect(h.body()).toBe(`one!\n${line(A)}\n${line(B)}\ntwo`);
  });

  it.each(['header', 'text', 'attachment'] as const)(
    'removing a %s image says so with an Undo that puts it back in place',
    async (place) => {
      const start = [
        line(B, 'header'),
        'Title',
        place === 'header' ? line(A, 'header') : 'one',
        place === 'text' ? line(A) : 'two',
        line(C, 'attachment'),
        ...(place === 'attachment' ? [line(A, 'attachment')] : []),
      ].join('\n');
      const h = host(start);
      expect(h.edits.remove(A)).toBe(true);
      await Promise.resolve();
      expect(h.body()).not.toContain(A);
      expect(h.said.map((s) => s.text)).toEqual(['Image removed']);
      h.said[0]?.undo();
      await Promise.resolve();
      expect(h.body()).toBe(start);
    },
  );

  it('placing an image where it already is, or in Attachments twice, keeps one line of it', async () => {
    const h = host(`Title\n${line(A)}\n${line(B, 'attachment')}`);
    await h.edits.place(A, 'text');
    expect(h.body()).toBe(`Title\n${line(A)}\n${line(B, 'attachment')}`);
    await h.edits.place(A, 'attachment');
    await h.edits.place(A, 'attachment');
    expect(h.body()).toBe(`Title\n${line(B, 'attachment')}\n${line(A, 'attachment')}`);
  });

  it('says nothing and removes nothing for an image that is not there', () => {
    const h = host('plain');
    expect(h.edits.remove(A)).toBe(false);
    expect(h.said).toEqual([]);
  });

  it('reports a write that fails', async () => {
    const fail = vi.fn();
    const edits = imageEdits({
      kind: 'note',
      read: () => '',
      write: () => Promise.reject(new Error('x')),
      say: vi.fn(),
      unsay: vi.fn(),
      fail,
    });
    await edits.caption(A, 'a');
    expect(fail).toHaveBeenCalledOnce();
  });

  it('an Undo from a capture that has ended does nothing to the next one', async () => {
    const h = host(`one\n${line(A)}`);
    h.edits.remove(A);
    const { undo } = h.said[0]!;
    h.edits.retire();
    expect(h.said).toEqual([]);
    h.set('the next capture');
    undo();
    await Promise.resolve();
    expect(h.body()).toBe('the next capture');
  });
});
