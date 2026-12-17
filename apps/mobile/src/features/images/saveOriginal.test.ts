import { describe, expect, it, vi } from 'vitest';
import { saveOriginal, savedName, type PictureSaver } from './saveOriginal';

const file = { bytes: new Uint8Array([1, 2]), mime: 'image/jpeg' };
const pipeline = (original: typeof file | null = file, name: string | null = 'IMG 1.jpg') => ({
  fetchOriginal: vi.fn(async () => original),
  originalName: vi.fn(async () => name),
});
const saver = (): PictureSaver & { calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    put: async (name) => (calls.push(`put ${name}`), 'file:///c/x/' + name),
    keep: async (uri) => void calls.push(`keep ${uri}`),
    drop: (uri) => void calls.push(`drop ${uri}`),
  };
};

describe('save original', () => {
  it('does nothing offline: no download, no file', async () => {
    const p = pipeline();
    const s = saver();
    expect(await saveOriginal(p, 'a', true, s)).toBe('offline');
    expect(p.fetchOriginal).not.toHaveBeenCalled();
    expect(s.calls).toEqual([]);
  });

  it('saves the original under its own name and clears the temporary copy', async () => {
    const s = saver();
    expect(await saveOriginal(pipeline(), 'a', false, s)).toBe('saved');
    expect(s.calls).toEqual([
      'put IMG 1.jpg',
      'keep file:///c/x/IMG 1.jpg',
      'drop file:///c/x/IMG 1.jpg',
    ]);
  });

  it('clears the copy when the gallery refuses it, and says nothing is there for no original', async () => {
    const s = saver();
    s.keep = async () => Promise.reject(new Error('no'));
    await expect(saveOriginal(pipeline(), 'a', false, s)).rejects.toThrow();
    expect(s.calls.at(-1)).toMatch(/^drop /);
    expect(await saveOriginal(pipeline(null), 'a', false, saver())).toBe('missing');
  });

  it('names the file safely and with an extension', () => {
    expect(savedName('a/b:c.png', 'image/png')).toBe('a_b_c.png');
    expect(savedName('photo', 'image/webp')).toBe('photo.webp');
    expect(savedName(null, 'image/jpeg')).toBe('image.jpg');
  });
});
