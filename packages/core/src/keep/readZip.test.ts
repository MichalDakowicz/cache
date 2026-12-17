import { zipSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { deriveNoteTitle, extractTags, parseChecklist } from '../notes';
import { keepCreatePatch, markKeepDuplicates } from './duplicates';
import { source } from '../../test/keepZipKit';
import { keepPictureReader, readKeepZip } from './readZip';

const NOW = new Date(Date.UTC(2026, 10, 18, 12));
const usec = (iso: string) => Date.parse(iso) * 1000;
const note = (over: Record<string, unknown>) => ({
  title: '',
  textContent: '',
  color: 'DEFAULT',
  isPinned: false,
  isArchived: false,
  isTrashed: false,
  createdTimestampUsec: usec('2024-03-01T10:00:00Z'),
  userEditedTimestampUsec: usec('2024-03-02T10:00:00Z'),
  ...over,
});
const json = (o: unknown) => strToU8(JSON.stringify(o));

const keep = (notes: Record<string, unknown>[]) =>
  zipSync(Object.fromEntries(notes.map((n, i) => [`Takeout/Keep/n${i}.json`, json(n)])));

const read = (bytes: Uint8Array, opts: Parameters<typeof readKeepZip>[1] = {}) =>
  readKeepZip(source(bytes).src, { now: NOW, ...opts });

async function ok(bytes: Uint8Array) {
  const r = await read(bytes);
  if (r.kind !== 'ok') throw new Error('unreadable');
  return r;
}

const UNREADABLE = { kind: 'unreadable' };

describe('readKeepZip', () => {
  it('keeps Polish text, a long note and an empty title as the body Cache stores', async () => {
    const long = 'x'.repeat(20_000);
    const r = await ok(
      keep([
        note({ title: 'Zażółć', textContent: 'gęślą jaźń\r\nwiersz 2' }),
        note({ textContent: long }),
        note({ title: 'Długa', textContent: long }),
      ]),
    );
    expect(r.notes[0]?.body).toBe('Zażółć\ngęślą jaźń\nwiersz 2');
    expect(r.notes[1]?.body).toBe(`\n${long}`);
    expect(deriveNoteTitle(r.notes[1]?.body ?? '')).toBe('');
    expect(r.notes[2]?.body.length).toBe(20_006);
    expect(r.notes[0]?.line).toBe('Zażółć · gęślą jaźń');
    expect(r.notes[1]?.line).toBe(`${'x'.repeat(119)}…`);
  });

  it('turns a checklist into ticked and unticked items', async () => {
    const r = await ok(
      keep([
        note({
          title: 'Zakupy',
          listContent: [
            { text: 'mleko', isChecked: true },
            { text: 'chleb', isChecked: false },
            { text: '', isChecked: false },
          ],
        }),
        note({ listContent: [{ text: 'a', isChecked: false }] }),
      ]),
    );
    expect(r.notes[0]?.body).toBe('Zakupy\n- [x] mleko\n- [ ] chleb');
    expect(parseChecklist(r.notes[0]?.body ?? '').map((i) => i.checked)).toEqual([true, false]);
    expect(r.notes[0]?.line).toBe('Zakupy · mleko');
    expect(r.notes[1]?.body).toBe('\n- [ ] a');
    expect(r.notes[1]?.line).toBe('a');
  });

  it('turns labels into clean tags on a last line', async () => {
    const r = await ok(
      keep([
        note({
          title: 'T',
          textContent: 'body',
          labels: [
            { name: 'My Label' },
            { name: '<script>alert(1)</script>' },
            { name: '🔥' },
            { name: '2024' },
            { name: 'Pilne!' },
            { name: 'my label' },
            { name: '-x-' },
          ],
        }),
      ]),
    );
    const body = r.notes[0]?.body ?? '';
    expect(body).toBe('T\nbody\n#mylabel #scriptalert1script #pilne');
    expect(extractTags(body)).toEqual(['mylabel', 'scriptalert1script', 'pilne']);
    expect(body).not.toContain('<');
  });

  it('carries pinned, archived, tint and the Keep dates', async () => {
    const r = await ok(
      keep([
        note({ title: 'a', isPinned: true, color: 'RED' }),
        note({ title: 'b', isArchived: true, color: 'DEFAULT' }),
      ]),
    );
    expect(r.notes[0]).toMatchObject({
      pinned: true,
      tint: 'clay',
      archivedAt: null,
      createdAt: '2024-03-01T10:00:00.000Z',
      updatedAt: '2024-03-02T10:00:00.000Z',
    });
    expect(r.notes[1]).toMatchObject({ tint: null, archivedAt: '2024-03-02T10:00:00.000Z' });
  });

  it('falls back to the import time for missing, garbage or absurd dates', async () => {
    const r = await ok(
      keep([
        note({ title: 'a', createdTimestampUsec: undefined, userEditedTimestampUsec: 'soon' }),
        note({ title: 'b', createdTimestampUsec: -5, userEditedTimestampUsec: 1e30 }),
        note({ title: 'c', createdTimestampUsec: 1, userEditedTimestampUsec: usec('2099-01-01') }),
      ]),
    );
    for (const n of r.notes) {
      expect(n.createdAt).toBe(NOW.toISOString());
      expect(n.updatedAt).toBe(NOW.toISOString());
    }
  });

  it('reads the dates whether they are numbers or strings of digits', async () => {
    const r = await ok(
      keep([
        note({
          title: 'a',
          createdTimestampUsec: '1709287200000000',
          userEditedTimestampUsec: '1709373600000000',
        }),
        note({ title: 'b', createdTimestampUsec: 1709287200000000, userEditedTimestampUsec: 'x1' }),
      ]),
    );
    expect(r.notes[0]).toMatchObject({
      createdAt: '2024-03-01T10:00:00.000Z',
      updatedAt: '2024-03-02T10:00:00.000Z',
    });
    expect(r.notes[1]?.createdAt).toBe('2024-03-01T10:00:00.000Z');
    expect(r.notes[1]?.updatedAt).toBe(NOW.toISOString());
  });

  it('leaves trashed notes out and counts them; counts attachments', async () => {
    const photo = [{ filePath: 'a.jpg', mimetype: 'image/jpeg' }];
    const r = await ok(
      keep([
        note({ title: 'gone', isTrashed: true }),
        note({ title: 'photo', textContent: 'hi', attachments: photo }),
        note({ title: 'drawing', attachments: [{ filePath: 'd.png', mimetype: 'image/png' }] }),
        note({ attachments: [{ filePath: 'r.3gp', mimetype: 'audio/3gpp' }] }),
        note({ title: 'plain', textContent: 'ok' }),
      ]),
    );
    expect(r.trashed).toBe(1);
    expect(r.withImages).toBe(3);
    expect(r.notes.map((n) => n.body)).toEqual(['photo\nhi', 'drawing', 'plain\nok']);
  });

  it('reads the pictures a note names, from its own folder, within the limits', async () => {
    const jpg = new Uint8Array(2048).map((_, i) => i % 251);
    const att = (filePath: string, mimetype = 'image/jpeg') => ({ filePath, mimetype });
    const zip = zipSync({
      'Takeout/Keep/a.json': json(note({ title: 'a', attachments: [att('a.jpg')] })),
      'Takeout/Keep/b.json': json(note({ attachments: [att('b.png', 'image/png')] })),
      'Takeout/Keep/c.json': json(
        note({ title: 'c', attachments: [att('big.jpg'), att('r.3gp', 'audio/3gpp')] }),
      ),
      'Takeout/Keep/d.json': json(
        note({ title: 'd', attachments: [att('../Drive/x.jpg'), att('missing.jpg')] }),
      ),
      'Takeout/Keep/a.jpg': jpg,
      'Takeout/Keep/b.png': jpg.subarray(0, 10),
      'Takeout/Keep/big.jpg': new Uint8Array(5000),
      'Takeout/Keep/r.3gp': jpg,
      'Takeout/Drive/x.jpg': jpg,
    });
    const limits = { imageBytes: 4096, totalImageBytes: 2048 + 10 };
    const r = await read(zip, { limits });
    if (r.kind !== 'ok') throw new Error('unreadable');
    expect(r.notes.map((n) => n.images.map((i) => [i.name, i.mime, i.entry.size]))).toEqual([
      [['a.jpg', 'image/jpeg', 2048]],
      [['b.png', 'image/png', 10]],
      [],
      [],
    ]);
    // read one at a time when added, against the run's total
    const readPicture = keepPictureReader(source(zip).src, limits);
    const [a, b] = [r.notes[0]!.images[0]!, r.notes[1]!.images[0]!];
    expect(await readPicture(a)).toEqual(jpg);
    expect((await readPicture(b))?.length).toBe(10);
    expect(await readPicture(a)).toBeNull();
    // a note of only a picture comes with an empty body; the same file again is the same note
    expect(r.notes[1]?.body).toBe('');
    expect(markKeepDuplicates([r.notes[1]!, r.notes[1]!], ['']).map((x) => x.duplicate)).toEqual([
      false,
      true,
    ]);
    expect(r.withImages).toBe(2);
  });

  it("counts only pictures against the media cap, never the notes' html", async () => {
    const files: Record<string, Uint8Array> = {};
    for (let i = 0; i < 5; i++) files[`Takeout/Keep/n${i}.html`] = strToU8('<p>');
    files['Takeout/Keep/a.json'] = json(
      note({ title: 'a', attachments: [{ filePath: 'z.jpg', mimetype: 'image/jpeg' }] }),
    );
    files['Takeout/Keep/z.jpg'] = new Uint8Array(4);
    const r = await read(zipSync(files), { limits: { images: 1 } });
    if (r.kind !== 'ok') throw new Error('unreadable');
    expect(r.notes[0]?.images.map((i) => i.name)).toEqual(['z.jpg']);
  });

  it('never reads the HTML text or the annotations', async () => {
    const r = await ok(
      keep([
        note({
          title: 'a',
          textContent: 'plain',
          textContentHtml: '<script>x</script>',
          annotations: [{}],
        }),
      ]),
    );
    expect(r.notes[0]?.body).toBe('a\nplain');
  });

  it('ignores JSON that is not a Keep note, and other entries', async () => {
    const r = await ok(
      zipSync({
        'Takeout/Keep/real.json': json(note({ title: 'real' })),
        'Takeout/Keep/other.json': json({ hello: 'world' }),
        'Takeout/Keep/list.json': json([1, 2]),
        'Takeout/Keep/broken.json': strToU8('{nope'),
        'Takeout/Keep/pic.jpg': new Uint8Array([1, 2, 3]),
        'Takeout/Keep/page.html': strToU8('<p>x</p>'),
        'Takeout/Drive/file.json': json(note({ title: 'drive' })),
        'Keep.json': json(note({ title: 'top' })),
        'Takeout/Keep/sub/deep.json': json(note({ title: 'deep' })),
      }),
    );
    expect(r.notes.map((n) => n.body)).toEqual(['real']);
  });

  it('is unreadable without Keep notes, for garbage and for a cut zip', async () => {
    const other = zipSync({ 'Takeout/Drive/a.json': json(note({ title: 'x' })) });
    expect(await read(other)).toEqual(UNREADABLE);
    expect(await read(zipSync({ 'Takeout/Keep/a.json': json({ a: 1 }) }))).toEqual(UNREADABLE);
    expect(await read(strToU8('this is not a zip file at all'))).toEqual(UNREADABLE);
    const noisy = Array.from({ length: 4000 }, (_, i) => (i * 7919 + 13) % 9973).join(' ');
    const good = keep([note({ title: 'a', textContent: noisy })]);
    expect(await read(good.subarray(0, good.length >> 1))).toEqual(UNREADABLE);
    expect(await read(new Uint8Array(0))).toEqual(UNREADABLE);
  });

  it('handles odd and traversal-looking entry names without trouble', async () => {
    const r = await ok(
      zipSync({
        'Takeout/Keep/ok.json': json(note({ title: 'ok' })),
        '../Keep/up.json': json(note({ title: 'up' })),
        '/Keep/abs.json': json(note({ title: 'abs' })),
        'Takeout/Keep/../evil.json': json(note({ title: 'evil' })),
        'Takeout/Keep/a\\b\u0000c.json': json(note({ title: 'odd' })),
      }),
    );
    expect(r.notes.map((n) => n.body).sort()).toEqual(['abs', 'odd', 'ok', 'up']);
  });

  it('refuses an entry over the note limit, and stops a bomb early', async () => {
    const big = json(note({ title: 'big', textContent: 'a'.repeat(2 * 1024 * 1024) }));
    expect(await read(zipSync({ 'Takeout/Keep/big.json': big }))).toEqual(UNREADABLE);

    const bomb = zipSync({
      'Takeout/Keep/bomb.json': strToU8(`{"title":"${'a'.repeat(64 * 1024 * 1024)}"}`),
    });
    expect(bomb.length).toBeLessThan(200_000);
    expect(await read(bomb)).toEqual(UNREADABLE);
  });

  it('refuses a total or a count over the limit', async () => {
    const many = keep([note({ title: 'a'.repeat(400) }), note({ title: 'b'.repeat(400) })]);
    expect(await read(many, { limits: { totalBytes: 600 } })).toEqual(UNREADABLE);
    expect(await read(many, { limits: { notes: 1 } })).toEqual(UNREADABLE);
    expect((await read(many, { limits: { notes: 2 } })).kind).toBe('ok');
  });
});

describe('markKeepDuplicates', () => {
  it('marks what is already there (any state) and repeats inside the zip', async () => {
    const r = await ok(
      keep([
        note({ title: 'a', textContent: 'one' }),
        note({ title: 'b', textContent: 'two' }),
        note({ title: 'a', textContent: 'one' }),
        note({ title: 'c', textContent: 'three' }),
      ]),
    );
    const rows = markKeepDuplicates(r.notes, ['b\r\ntwo  \n\n', 'other']);
    expect(rows.map((x) => x.duplicate)).toEqual([false, true, true, false]);
    const again = markKeepDuplicates(
      r.notes,
      r.notes.map((n) => n.body),
    );
    expect(again.every((x) => x.duplicate)).toBe(true);
  });

  it('writes a create without a reminder, even for a "remind me" line', async () => {
    const r = await ok(keep([note({ title: 'x', textContent: 'remind me tomorrow 9am' })]));
    const first = r.notes[0];
    if (!first) throw new Error('no note');
    expect(keepCreatePatch(first)).toMatchObject({
      remind_at: null,
      created_at: '2024-03-01T10:00:00.000Z',
    });
  });
});
