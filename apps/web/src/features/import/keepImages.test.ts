// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { markKeepDuplicates, type ImportNote, type KeepImage } from '@cache/core';
import { addImages } from '../images/addImages';
import { createWithPictures, onceEach } from './keepImages';
import { keepSheet } from './keepText';

vi.mock('../images/addImages', () => ({ addImages: vi.fn() }));

const picture = (name: string) => ({ name, mime: 'image/jpeg' }) as KeepImage;
const note = (body: string, ...names: string[]) =>
  ({ body, line: 'x', updatedAt: 'then', images: names.map(picture) }) as unknown as ImportNote;
const engine = () => ({ create: vi.fn(), update: vi.fn(), remove: vi.fn() });
const read = async () => new Uint8Array([1]);

beforeEach(() => {
  vi.mocked(addImages).mockReset();
  vi.mocked(addImages).mockImplementation(async (_files, _parent, known) => [...known!]);
});

describe('a Keep note with pictures', () => {
  it('is created with header lines, then given its pictures', async () => {
    const e = engine();
    const out = await createWithPictures(e as never, note('Cabin', 'a.jpg', 'b.jpg'), {}, read);
    expect(out).toEqual({ kept: true, failed: false });
    const [, patch, noteId] = e.create.mock.calls[0]!;
    expect(patch.body).toMatch(
      /^!\[\]\(cache-image:\S+ "header"\)\n!\[\]\(cache-image:\S+ "header"\)\nCabin$/,
    );
    expect(vi.mocked(addImages).mock.calls.map((c) => c[1])).toEqual([
      { kind: 'note', id: noteId },
      { kind: 'note', id: noteId },
    ]);
    expect(e.update).not.toHaveBeenCalled();
  });

  it('loses the line of a picture that cannot be read or stored', async () => {
    const e = engine();
    vi.mocked(addImages).mockResolvedValue([]);
    expect(await createWithPictures(e as never, note('Cabin', 'a.jpg'), {}, read)).toEqual({
      kept: true,
      failed: true,
    });
    expect(e.update.mock.calls[0]![2]).toEqual({ body: 'Cabin', updated_at: 'then' });
    const gone = await createWithPictures(e as never, note('', 'a.jpg'), {}, async () => null);
    expect(gone).toEqual({ kept: false, failed: false });
    expect(e.remove).toHaveBeenCalled();
  });

  it('says images came along only when a new note has some', () => {
    const sheet = (duplicate: boolean) =>
      keepSheet({ rows: [{ note: note('a', 'a.jpg'), duplicate }], trashed: 0, withImages: 0 });
    expect(sheet(false).notes).toEqual(['Images came along as headers']);
    expect(sheet(true).notes).toEqual([]);
  });

  it('is told apart from another of only pictures by their file names', () => {
    const header = '![](cache-image:00000001-0000-4000-8000-000000000000 "header")';
    const known = [
      { body: `${header}\nReceipt`, images: ['a.jpg'] },
      { body: header, images: ['c.jpg'] },
    ];
    const marked = markKeepDuplicates(
      [note('Receipt', 'a.jpg'), note('Receipt', 'b.jpg'), note('', 'c.jpg'), note('', 'd.jpg')],
      known,
    );
    expect(marked.map((r) => r.duplicate)).toEqual([true, false, true, false]);
    // a note with text is still the same note once its pictures are in it
    expect(
      markKeepDuplicates([note('T\nwords', 'z.jpg')], [`${header}\nT\nwords`])[0]!.duplicate,
    ).toBe(true);
  });
});

describe('onceEach', () => {
  it('says each text one time', () => {
    const say = vi.fn();
    const once = onceEach(say);
    once("Couldn't save the image");
    once("Couldn't save the image");
    once('other');
    expect(say).toHaveBeenCalledTimes(2);
  });
});
