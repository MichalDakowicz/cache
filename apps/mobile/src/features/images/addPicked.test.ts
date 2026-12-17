import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = { live: true };
const toast = vi.fn();
const addImages = vi.fn();
vi.mock('../../ui/Toast', () => ({ toast }));
vi.mock('../sync/syncInstance', () => ({ sessionGuard: () => () => session.live }));
vi.mock('./pickGuard', () => ({ whenOpen: (fn: () => void) => fn() }));
vi.mock('./addImages', () => ({ addImages, NOT_SAVED: "Couldn't save the image" }));

const { addPicked } = await import('./addPicked');

const pic = { uri: 'file:///p', mimeType: 'image/jpeg', size: 1, name: null };
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  session.live = true;
  toast.mockClear();
});

describe('pictures picked for a saved note', () => {
  it("say they couldn't be saved when storing them fails", async () => {
    addImages.mockRejectedValueOnce(new Error('disk full'));
    const done = vi.fn();
    addPicked([pic], { kind: 'note', id: 'n1' }, done);
    await settle();
    expect(done).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith("Couldn't save the image");
  });

  it('say nothing when the sign-in ended meanwhile', async () => {
    addImages.mockImplementationOnce(async () => {
      session.live = false;
      throw new Error('signed out');
    });
    addPicked([pic], { kind: 'note', id: 'n1' }, vi.fn());
    await settle();
    expect(toast).not.toHaveBeenCalled();
  });

  it('hand the stored ids on', async () => {
    addImages.mockResolvedValueOnce(['a', 'b']);
    const done = vi.fn();
    addPicked([pic, pic], { kind: 'note', id: 'n1' }, done);
    await settle();
    expect(done).toHaveBeenCalledWith(['a', 'b']);
    expect(toast).not.toHaveBeenCalled();
  });
});
