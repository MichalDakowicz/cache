import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { rawZip, source } from '../../test/keepZipKit';
import { readKeepZip } from './readZip';

const note = strToU8(JSON.stringify({ title: 'a', textContent: 'b' }));

describe('a crafted Keep zip', () => {
  it('is unreadable when many entries share one local header', async () => {
    const entries = Array.from({ length: 2000 }, () => ({
      name: 'Keep/a.json',
      data: note,
      offset: 0,
    }));
    const zip = rawZip(entries);
    const started = Date.now();
    expect(await readKeepZip(source(zip).src)).toEqual({ kind: 'unreadable' });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('is unreadable when two entries point at the same data, even with a limit to spare', async () => {
    const zip = rawZip([
      { name: 'Keep/a.json', data: note },
      { name: 'Keep/b.json', data: note, offset: 0 },
    ]);
    expect(await readKeepZip(source(zip).src)).toEqual({ kind: 'unreadable' });
  });
});

describe('the compressed budget', () => {
  it('is spent by entries that inflate to nothing', async () => {
    const empty = new Uint8Array(0);
    const zip = rawZip(
      Array.from({ length: 5 }, (_, i) => ({ name: `Keep/${i}.json`, data: empty })),
    );
    const ok = await readKeepZip(source(zip).src, { limits: { totalBytes: 1000 } });
    expect(ok).toEqual({ kind: 'unreadable' }); // no notes at all
    const real = rawZip([
      { name: 'Keep/a.json', data: note },
      ...Array.from({ length: 5 }, (_, i) => ({ name: `Keep/${i}.json`, data: empty })),
    ]);
    // each empty entry is 2 compressed bytes; 1 byte of budget left after the note is not enough
    const tight = await readKeepZip(source(real).src, { limits: { totalBytes: note.length + 5 } });
    expect(tight).toEqual({ kind: 'unreadable' });
    const roomy = await readKeepZip(source(real).src, { limits: { totalBytes: 100000 } });
    expect(roomy.kind).toBe('ok');
  });
});

describe('local headers', () => {
  it('are unreadable with a big extra field, and fine with a small one', async () => {
    const entry = (localExtra: number) => rawZip([{ name: 'Keep/a.json', data: note, localExtra }]);
    expect(await readKeepZip(source(entry(65535)).src)).toEqual({ kind: 'unreadable' });
    expect((await readKeepZip(source(entry(28)).src)).kind).toBe('ok');
  });
});
