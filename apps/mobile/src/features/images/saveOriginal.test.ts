import { describe, expect, it, vi } from 'vitest';
import {
  NOT_SAVED_ORIGINAL,
  SAVED,
  SAVE_LIMIT_MS,
  saveAndSay,
  saveOriginal,
  savedName,
  type PictureSaver,
} from './saveOriginal';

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

  it('says what happened: saved, or that the original could not be saved', async () => {
    const say = vi.fn();
    await saveAndSay(pipeline(), 'a', false, saver(), say);
    const full = saver();
    full.put = async () => Promise.reject(new Error('no space'));
    await saveAndSay(pipeline(), 'a', false, full, say);
    const refused = saver();
    refused.keep = async () => Promise.reject(new Error('permission'));
    await saveAndSay(pipeline(), 'a', false, refused, say);
    const failing = { ...pipeline(), fetchOriginal: async () => Promise.reject(new Error('net')) };
    await saveAndSay(failing, 'a', false, saver(), say);
    expect(say.mock.calls.map((c) => c[0])).toEqual([
      SAVED,
      NOT_SAVED_ORIGINAL,
      NOT_SAVED_ORIGINAL,
      NOT_SAVED_ORIGINAL,
    ]);
  });

  it('tells a failure when there is no pipeline or the save never ends', async () => {
    vi.useFakeTimers();
    const say = vi.fn();
    await saveAndSay(null, 'a', false, saver(), say);
    const hung = { ...pipeline(), fetchOriginal: () => new Promise<never>(() => undefined) };
    const done = saveAndSay(hung, 'a', false, saver(), say);
    await vi.advanceTimersByTimeAsync(SAVE_LIMIT_MS);
    await done;
    vi.useRealTimers();
    expect(say.mock.calls.map((c) => c[0])).toEqual([NOT_SAVED_ORIGINAL, NOT_SAVED_ORIGINAL]);
  });
});
