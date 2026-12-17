// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { addImages } from '../images/addImages';
import { createRow } from '../sync/writes';
import { editBody } from './editBody';
import { useCaptureImages } from './useCaptureImages';

vi.mock('../sync/useSyncStatus', () => ({ useSyncStatus: () => ({ status: { offline: false } }) }));
vi.mock('../sync/writes', () => ({ createRow: vi.fn(), updateRow: vi.fn() }));
vi.mock('./editBody', () => ({ editBody: vi.fn(async () => undefined) }));
vi.mock('../images/addImages', () => ({
  addImages: vi.fn(async (_f, _p, ids: string[]) => ids),
  refused: () => false,
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('capture images', () => {
  it('stay in memory until the note is queued, then are stored under the ids in its body', async () => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = vi.fn();
    const lines: string[] = [];
    const editor = { spot: () => null, insertImages: (l: string[]) => lines.push(...l) };
    let hook!: ReturnType<typeof useCaptureImages>;
    const Probe = () => {
      hook = useCaptureImages({ editor, openBar: vi.fn() } as never);
      return null;
    };
    act(() => createRoot(document.createElement('div')).render(createElement(Probe)));
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    act(() =>
      hook.handlers.onPaste({
        clipboardData: { files: [file], getData: () => '' },
        preventDefault: () => undefined,
      } as never),
    );
    expect(lines).toHaveLength(1);
    expect(addImages).not.toHaveBeenCalled();

    await hook.save(lines[0]!, {});
    const noteId = vi.mocked(createRow).mock.calls[0]![2];
    const [files, parent, ids] = vi.mocked(addImages).mock.calls[0]!;
    expect(files).toEqual([file]);
    expect(parent).toEqual({ kind: 'note', id: noteId });
    expect(lines[0]).toContain(ids![0]);
    expect(vi.mocked(createRow).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(addImages).mock.invocationCallOrder[0]!,
    );
  });

  it('takes only the lost lines out of the note as it is when the picture fails', async () => {
    vi.mocked(addImages).mockResolvedValueOnce([]);
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = vi.fn();
    const lines: string[] = [];
    const editor = { spot: () => null, insertImages: (l: string[]) => lines.push(...l) };
    let hook!: ReturnType<typeof useCaptureImages>;
    const Probe = () => {
      hook = useCaptureImages({ editor, openBar: vi.fn() } as never);
      return null;
    };
    act(() => createRoot(document.createElement('div')).render(createElement(Probe)));
    act(() =>
      hook.handlers.onPaste({
        clipboardData: {
          files: [new File(['x'], 'a.png', { type: 'image/png' })],
          getData: () => '',
        },
        preventDefault: () => undefined,
      } as never),
    );
    await hook.save(`Title\n${lines[0]}`, {});
    const change = vi.mocked(editBody).mock.calls[0]![2];
    expect(change(`Title, then typed\n${lines[0]}`)).toBe('Title, then typed');
    // closing the bar drops what it no longer holds
    hook.clear('');
    expect(URL.revokeObjectURL).not.toThrow();
  });

  it('keeps the pictures of a save that is still creating its note when the bar closes', async () => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = vi.fn();
    const lines: string[] = [];
    const editor = { spot: () => null, insertImages: (l: string[]) => lines.push(...l) };
    let hook!: ReturnType<typeof useCaptureImages>;
    const Probe = () => {
      hook = useCaptureImages({ editor, openBar: vi.fn() } as never);
      return null;
    };
    act(() => createRoot(document.createElement('div')).render(createElement(Probe)));
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    act(() =>
      hook.handlers.onPaste({
        clipboardData: { files: [file], getData: () => '' },
        preventDefault: () => undefined,
      } as never),
    );
    let made!: () => void;
    vi.mocked(createRow).mockImplementationOnce(
      () => new Promise((r) => (made = () => r({} as never))),
    );
    const saving = hook.save(lines[0]!, {});
    hook.clear('');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    made();
    await saving;
    expect(vi.mocked(addImages).mock.calls.at(-1)![0]).toEqual([file]);
  });
});
