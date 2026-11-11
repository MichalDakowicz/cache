import { describe, expect, it, vi } from 'vitest';
import { requestDisconnect } from './disconnectRequest';

const setup = (...reads: ('none' | 'unknown' | { edits: number; items: [] })[]) => {
  const read = vi.fn();
  for (const r of reads) read.mockResolvedValueOnce(r);
  return { read, disconnect: vi.fn(), confirm: vi.fn(), unreadable: vi.fn() };
};

describe('a click on Disconnect', () => {
  it('goes straight through when everything is on the server', async () => {
    const s = setup('none');
    await requestDisconnect(s);
    expect(s.disconnect).toHaveBeenCalledOnce();
    expect(s.unreadable).not.toHaveBeenCalled();
  });

  it('asks first when edits would be lost', async () => {
    const s = setup({ edits: 2, items: [] });
    await requestDisconnect(s);
    expect(s.confirm).toHaveBeenCalledWith({ edits: 2, items: [] });
    expect(s.disconnect).not.toHaveBeenCalled();
  });

  it('says so when the copy cannot be read, disconnects nothing and reads again on the next click', async () => {
    const s = setup('unknown', 'unknown', 'none');
    await requestDisconnect(s);
    await requestDisconnect(s);
    expect(s.unreadable).toHaveBeenCalledTimes(2);
    expect(s.disconnect).not.toHaveBeenCalled();
    await requestDisconnect(s);
    expect(s.read).toHaveBeenCalledTimes(3);
    expect(s.disconnect).toHaveBeenCalledOnce();
  });
});
