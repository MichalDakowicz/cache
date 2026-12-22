import { beforeEach, describe, expect, it, vi } from 'vitest';

// the real rows editor and note picks without a renderer: effects at once, cleanups on `unmount`
const cleanups: (() => void)[] = [];
vi.mock('react', () => ({
  useRef: <T>(current: T) => ({ current }),
  useMemo: <T>(make: () => T) => make(),
  useCallback: <T>(fn: T) => fn,
  useReducer: () => [0, () => {}],
  useEffect: (fn: () => void | (() => void)) => {
    const off = fn();
    if (off) cleanups.push(off);
  },
}));
const unmount = () => cleanups.splice(0).forEach((off) => off());

/** What happens while the camera is up. */
let meanwhile = () => {};
const pic = { uri: 'file:///p', mimeType: 'image/jpeg', size: 1, name: null };
const take = async () => {
  meanwhile();
  return [pic];
};
const LINE = '![](cache-image:11111111-1111-4111-8111-111111111111)';
/** Storing the picture: finished when the test calls it. */
let stored = () => {};
let body = '';
vi.mock('../images/addPicked', () => ({
  addPicked: (_p: unknown, _parent: unknown, done: (ids: string[]) => void) => {
    stored = () => done(['11111111-1111-4111-8111-111111111111']);
  },
}));
vi.mock('./editBody', () => ({
  editBody: async (_id: string, change: (b: string) => string) => void (body = change(body)),
}));
vi.mock('../images/pickImages', () => ({ takePhoto: take, pickFromGallery: take }));
vi.mock('../images/pickGuard', () => ({ whenOpen: (fn: () => void) => fn() }));
vi.mock('../images/pickDestination', () => ({ rememberPick: () => {}, forgetPick: () => {} }));
vi.mock('../sync/syncInstance', () => ({ sessionGuard: () => () => true }));
vi.mock('../lock/lockStore', () => ({ isOpen: () => true }));
vi.mock('../lock/activity', () => ({ noteTouch: () => {} }));
vi.mock('../../native/cacheDir', () => ({ deleteCacheFile: () => {} }));
vi.mock('../docs/docPicks', () => ({ addToDoc: () => {} }));
vi.mock('./saveToast', () => ({}));

const { useNotePicks } = await import('./useNotePicks');
const { useRowsEditor } = await import('./useRowsEditor');
const { composeBody, takeBody } = await import('./noteFrame');

const outer = { head: [], attach: [] };
/** The note screen over the saved body, or over rows as they were typed (blank ones first). */
function openNote(rows = takeBody(body).rest) {
  const editor = useRowsEditor(rows, (text) => void (body = composeBody(outer, 'Title', text)));
  body = composeBody(outer, 'Title', editor.read());
  return { editor, picks: useNotePicks('n1', editor) };
}
type Note = ReturnType<typeof openNote>;
const caret = ({ editor }: Note, row: number, offset: number) =>
  editor.onSelection(editor.rows[row]!.id, offset, offset);
const text = () => takeBody(body).rest;

beforeEach(() => {
  unmount();
  meanwhile = () => {};
});

describe.each([
  ['with the note mounted anew', true],
  ['before the note is mounted anew', false],
])('a photo after a relaunch, under blank first rows, %s', (_name, remount) => {
  const pick = async (row: number, offset: number) => {
    const note = openNote('\nAlpha\nBravo\nCharlie');
    caret(note, row, offset);
    meanwhile = () => {
      unmount();
      if (remount) openNote();
    };
    await note.picks.choose('camera');
    stored();
  };

  it('goes after the caret line', async () => {
    await pick(2, 'Bravo'.length);
    expect(text()).toBe(`Alpha\nBravo\n${LINE}\nCharlie`);
  });

  it('goes to the start of the text when the caret was on a blank row', async () => {
    await pick(0, 0);
    expect(text().replace(/\n+/g, '\n').trim()).toBe(`${LINE}\nAlpha\nBravo\nCharlie`);
  });
});

describe('a picture still being stored when its note is closed and opened again', () => {
  it.each(['choose', 'paste'] as const)('%s: goes after the same line', async (how) => {
    const note = openNote('Alpha\nBravo\nCharlie');
    note.editor.enter(note.editor.rows[0]!.id);
    const added = note.editor.rows[1]!.id;
    note.editor.onText(added, 'New');
    note.editor.onSelection(added, 3, 3);
    if (how === 'choose') await note.picks.choose('gallery');
    else note.picks.paste(added, pic);
    unmount();
    openNote();
    stored();
    expect(text()).toBe(`Alpha\nNew\n${LINE}\nBravo\nCharlie`);
  });

  it.each([
    ['choose', true],
    ['choose', false],
    ['paste', true],
    ['paste', false],
  ] as const)(
    '%s: follows its line past a row typed above it (reopened: %s)',
    async (how, reopen) => {
      const note = openNote('Alpha\nBravo\nCharlie');
      const bravo = note.editor.rows[1]!.id;
      caret(note, 1, 'Bravo'.length);
      if (how === 'choose') await note.picks.choose('gallery');
      else note.picks.paste(bravo, pic);
      note.editor.enter(note.editor.rows[0]!.id);
      note.editor.onText(note.editor.rows[1]!.id, 'Bought two litres of milk');
      unmount();
      if (reopen) openNote();
      stored();
      expect(text()).toBe(`Alpha\nBought two litres of milk\nBravo\n${LINE}\nCharlie`);
    },
  );
});

it('a picture goes to the empty row that has the caret, not to the row edited before', async () => {
  const note = openNote('Alpha\nBravo\nCharlie');
  caret(note, 1, 'Bravo'.length);
  note.editor.enter(note.editor.rows[0]!.id);
  // an empty input takes the focus without reporting a selection
  note.editor.onFocus(note.editor.rows[1]!.id);
  await note.picks.choose('gallery');
  stored();
  expect(text().replace(/\n+/g, '\n')).toBe(`Alpha\n${LINE}\nBravo\nCharlie`);
});
