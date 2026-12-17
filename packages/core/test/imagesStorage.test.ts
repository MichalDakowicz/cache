import { afterEach, describe, expect, it, vi } from 'vitest';

const bytes = new Uint8Array([1, 2, 3]);
/** React Native's Blob: no arrayBuffer(), its bytes are read through a FileReader. */
const nativeBlob = { size: 3, type: 'image/png' };
const download = vi.fn(async () => ({ data: nativeBlob, error: null }));
vi.mock('../src/auth', () => ({
  getClient: () => ({ storage: { from: () => ({ download }) } }),
}));

class NativeFileReader {
  result: ArrayBuffer | null = null;
  error: Error | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsArrayBuffer(blob: unknown) {
    queueMicrotask(() => {
      if (blob !== nativeBlob) {
        this.error = new Error('not the downloaded blob');
        return this.onerror?.();
      }
      this.result = bytes.slice().buffer;
      this.onload?.();
    });
  }
}

const { createSupabaseImageStorage } = await import('../src/images/storage');

afterEach(() => vi.unstubAllGlobals());

describe('image downloads', () => {
  it('read a React Native Blob, which has no arrayBuffer(), through a FileReader', async () => {
    vi.stubGlobal('FileReader', NativeFileReader);
    await expect(createSupabaseImageStorage().download('o/i/original.png')).resolves.toEqual(bytes);
  });

  it('read a web Blob directly', async () => {
    download.mockResolvedValueOnce({ data: new Blob([bytes]) as never, error: null });
    await expect(createSupabaseImageStorage().download('o/i/original.png')).resolves.toEqual(bytes);
  });
});
