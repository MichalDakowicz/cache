import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { rawZip, source } from '../../test/keepZipKit';
import { readKeepZip } from './readZip';

const NOW = new Date(Date.UTC(2026, 10, 18, 12));
const note = (title: string, text = '') =>
  strToU8(
    JSON.stringify({
      title,
      textContent: text,
      color: 'DEFAULT',
      isPinned: false,
      isArchived: false,
      isTrashed: false,
      createdTimestampUsec: 1709287200000000,
      userEditedTimestampUsec: 1709373600000000,
    }),
  );
const read = (bytes: Uint8Array) => readKeepZip(source(bytes).src, { now: NOW });
const titles = async (bytes: Uint8Array) => {
  const r = await read(bytes);
  return r.kind === 'ok' ? r.notes.map((n) => n.body) : r.kind;
};
const entry = (name: string, title: string, over = {}) => ({
  name: `Takeout/Keep/${name}.json`,
  data: note(title),
  ...over,
});

describe('readKeepZip as random access', () => {
  it('reads only the directory and the notes, not the attachments', async () => {
    const photo = new Uint8Array(8 * 1024 * 1024).map((_, i) => (i * 31) % 251);
    const zip = zipSync({
      'Takeout/Keep/a.json': note('a'),
      'Takeout/Keep/b.json': note('b'),
      'Takeout/Keep/photo.jpg': [photo, { level: 0 }],
      'Takeout/Drive/video.mp4': [photo, { level: 0 }],
    });
    const { src, reads } = source(zip);
    const r = await readKeepZip(src, { now: NOW });
    expect(r.kind === 'ok' && r.notes.length).toBe(2);
    expect(zip.length).toBeGreaterThan(16 * 1024 * 1024);
    expect(reads.bytes).toBeLessThan(zip.length / 100);
  });

  it('finds sizes in the directory for entries that follow their data with a descriptor', async () => {
    // stored text holding bytes that look like a descriptor and a local header
    const tricky = 'PK\u0007\u0008 PK\u0003\u0004 PK\u0001\u0002 PK\u0005\u0006';
    const zip = rawZip([
      entry('a', 'a', { descriptor: true }),
      { name: 'Takeout/Keep/b.json', data: note('b', tricky), method: 0, descriptor: true },
      entry('c', 'c', { descriptor: true }),
    ]);
    const r = await read(zip);
    expect(r.kind === 'ok' && r.notes.map((n) => n.body)).toEqual(['a', `b\n${tricky}`, 'c']);
  });

  it('reads a ZIP64 end record and ZIP64 entry fields', async () => {
    const zip = rawZip([entry('a', 'a', { zip64: true }), entry('b', 'b')], { zip64End: true });
    expect(await titles(zip)).toEqual(['a', 'b']);
  });

  it('finds the end record under a long comment, even one that holds the signature', async () => {
    const comment = new Uint8Array(40_000).fill(0x61);
    comment.set([0x50, 0x4b, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 100);
    expect(await titles(rawZip([entry('a', 'a')], { comment }))).toEqual(['a']);
    expect(await titles(rawZip([entry('a', 'a')], { comment: strToU8('hi') }))).toEqual(['a']);
  });

  it('refuses an encrypted entry, and an unknown method', async () => {
    expect(await titles(rawZip([entry('a', 'a', { flags: 1 })]))).toBe('unreadable');
    expect(await titles(rawZip([entry('a', 'a', { method: 9 })]))).toBe('unreadable');
  });

  it('refuses offsets beyond the end and a local header that names another file', async () => {
    expect(await titles(rawZip([entry('a', 'a', { offset: 5_000_000 })]))).toBe('unreadable');
    expect(await titles(rawZip([entry('a', 'a', { offset: 7 })]))).toBe('unreadable');
    expect(await titles(rawZip([entry('a', 'a', { localName: 'Takeout/Keep/x.json' })]))).toBe(
      'unreadable',
    );
    const zip = rawZip([entry('a', 'a', { zip64: true })], { zip64End: true });
    expect(await titles(zip.subarray(0, zip.length - 30))).toBe('unreadable');
  });

  it('stops a bomb whose header lies about its size, long before its end', async () => {
    const zip = rawZip([
      { name: 'Takeout/Keep/bomb.json', data: strToU8('a'.repeat(64 * 1024 * 1024)), claim: 100 },
      { name: 'Takeout/Drive/pad.bin', data: new Uint8Array(2_000_000), method: 0 },
    ]);
    const { src, reads } = source(zip);
    expect(await readKeepZip(src, { now: NOW })).toEqual({ kind: 'unreadable' });
    // the end of the file (65,557 bytes) is always read; the bomb alone is 65,000 more
    expect(reads.bytes).toBeLessThan(100_000);
  });

  it('refuses more than 20,000 note entries before reading any', async () => {
    const zip = rawZip(
      Array.from({ length: 20_001 }, (_, i) => ({
        name: `Takeout/Keep/n${i}.json`,
        data: new Uint8Array(1),
        method: 0,
      })),
    );
    const { src, reads } = source(zip);
    expect(await readKeepZip(src, { now: NOW })).toEqual({ kind: 'unreadable' });
    expect(reads.calls).toBeLessThanOrEqual(3);
  });

  it('is unreadable when the data is cut inside the deflate stream', async () => {
    const noisy = Array.from({ length: 4000 }, (_, i) => (i * 7919 + 13) % 9973).join(' ');
    const zip = rawZip([entry('a', noisy)]);
    const cut = zip.slice();
    cut.fill(0xff, 60, 120);
    expect(await titles(cut)).toBe('unreadable');
  });
});
