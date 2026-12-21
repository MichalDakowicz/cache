import { beforeEach, describe, expect, it, vi } from 'vitest';

// the hooks run without a renderer: effects at once, their cleanups on `unmount`
const cleanups: (() => void)[] = [];
vi.mock('react', () => ({
  useRef: <T>(current: T) => ({ current }),
  useMemo: <T>(make: () => T) => make(),
  useCallback: <T>(fn: T) => fn,
  useEffect: (fn: () => void | (() => void)) => {
    const off = fn();
    if (off) cleanups.push(off);
  },
}));
const unmount = () => cleanups.splice(0).forEach((off) => off());

const session = { live: true };
/** What happens while the camera is up. */
let meanwhile = () => {};
const pic = { uri: 'file:///p.jpg' };
const take = async () => {
  meanwhile();
  return [pic];
};
const addToNote = vi.fn();
const addToDoc = vi.fn();
const handToBar = vi.fn();
const deleted = vi.fn();
const stageBatch = vi.fn();
vi.mock('../sync/syncInstance', () => ({
  sessionGuard: () => {
    const was = session.live;
    return () => was && session.live;
  },
}));
vi.mock('../images/pickImages', () => ({
  takePhoto: take,
  pickFromGallery: take,
  takePendingPicks: () => {},
}));
vi.mock('../images/pickDestination', () => ({
  rememberPick: () => {},
  forgetPick: () => {},
  keptPick: () => null,
}));
vi.mock('../../native/cacheDir', () => ({ deleteCacheFile: deleted }));
vi.mock('./pickTarget', () => ({ addToNote, setPickTarget: () => () => {} }));
vi.mock('../docs/docPicks', () => ({ addToDoc }));
vi.mock('./noteNav', () => ({ docBridgeFor: () => ({}) }));
vi.mock('./barHandoff', () => ({ handToBar, mountBar: () => () => {} }));
vi.mock('../images/stageBatch', () => ({ stageBatch }));
vi.mock('../images/pickGuard', () => ({ whenOpen: (fn: () => void) => fn() }));
vi.mock('../images/addImages', () => ({}));
vi.mock('../images/previews', () => ({}));
vi.mock('../images/stagedImages', () => ({ createStagedImages: () => ({}) }));
vi.mock('../../native/imageBlobs', () => ({ openStagedBlobs: () => ({}) }));
vi.mock('../../native/readFile', () => ({}));
vi.mock('../../ui/Toast', () => ({}));
vi.mock('../docs/docPictures', () => ({}));
vi.mock('./editBody', () => ({}));
vi.mock('./saveToast', () => ({}));

const { useNotePicks } = await import('./useNotePicks');
const { useDocPicks } = await import('../docs/useDocPicks');
const { useCaptureImages } = await import('./useCaptureImages');

const spot = { id: 4, offset: 3 };
const anchor = { row: 1, offset: 3 };
const noteEditor = { spot: () => spot, anchorOf: () => anchor } as never;
const docEditor = { active: { row: 1 }, ids: [10, 11, 12] } as never;
const pickInDoc = async () => {
  const picks = useDocPicks('d1', docEditor);
  picks.mark();
  await picks.choose('camera');
};
const capture = () =>
  useCaptureImages({ editor: noteEditor, noteId: () => 'cap' } as never).choose('camera');

beforeEach(() => {
  unmount();
  vi.clearAllMocks();
  session.live = true;
  meanwhile = () => {};
});

describe('a photo whose screen was mounted anew under the camera', () => {
  it('goes to the note by row position, not by the old row id', async () => {
    meanwhile = unmount;
    await useNotePicks('n1', noteEditor).choose('camera');
    expect(addToNote).toHaveBeenCalledWith([pic], 'n1', anchor);
  });

  it('goes to the note by row id while its screen lives', async () => {
    await useNotePicks('n1', noteEditor).choose('camera');
    expect(addToNote).toHaveBeenCalledWith([pic], 'n1', spot);
  });

  it('goes after the same row of the doc, not to its end', async () => {
    meanwhile = unmount;
    await pickInDoc();
    expect(addToDoc).toHaveBeenCalledWith([pic], 'd1', 1);
  });
});

describe('a photo accepted after a sign-out', () => {
  it.each([
    ['note', () => useNotePicks('n1', noteEditor).choose('camera')],
    ['doc', pickInDoc],
    ['capture bar', capture],
  ])('for the %s is dropped and its file deleted', async (_name, pick) => {
    meanwhile = () => {
      session.live = false;
      unmount();
    };
    await pick();
    expect(deleted).toHaveBeenCalledWith(pic.uri);
    for (const given of [addToNote, addToDoc, handToBar, stageBatch])
      expect(given).not.toHaveBeenCalled();
  });
});
