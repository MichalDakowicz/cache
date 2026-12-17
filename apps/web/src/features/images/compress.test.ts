// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPRESS_TIMEOUT_MS, compress } from './compress';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('compress', () => {
  it('gives up on a worker that never answers, and ends it', async () => {
    vi.useFakeTimers();
    const terminate = vi.fn();
    vi.stubGlobal(
      'Worker',
      class {
        terminate = terminate;
        postMessage() {}
      },
    );
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    vi.stubGlobal(
      'Image',
      class {
        onerror: (() => void) | null = null;
        set src(_: string) {
          queueMicrotask(() => this.onerror?.());
        }
      },
    );
    const out = expect(compress(new File(['x'], 'a.png'))).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(COMPRESS_TIMEOUT_MS + 1);
    await out;
    expect(terminate).toHaveBeenCalled();
  });
});
