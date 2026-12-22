import { afterEach, describe, expect, it, vi } from 'vitest';
import { askServer, setSecretsCopyProvider } from './copy';

afterEach(() => setSecretsCopyProvider(null));

describe('askServer', () => {
  it('sends nothing when the device knows it is offline: supabase-js would retry for seconds', async () => {
    setSecretsCopyProvider(null, () => true);
    const then = vi.fn();
    expect(await askServer({ then } as unknown as PromiseLike<{ error: null }>)).toBeNull();
    expect(then).not.toHaveBeenCalled();
  });

  it('leaves the answer to the copy only when the server was not reached', async () => {
    const refused = { error: { message: 'no' }, status: 403 };
    expect(await askServer(Promise.resolve({ error: {}, status: 0 }))).toBeNull();
    expect(await askServer(Promise.resolve(refused))).toBe(refused);
  });
});
