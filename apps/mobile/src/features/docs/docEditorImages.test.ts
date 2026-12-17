import { describe, expect, it, vi } from 'vitest';

// the hook is called once and driven through its api: state lives in its refs, drawing is not needed
vi.mock('react', () => ({
  useRef: (v: unknown) => ({ current: v }),
  useCallback: (f: unknown) => f,
  useMemo: (f: () => unknown) => f(),
  useState: (v: unknown) => [typeof v === 'function' ? (v as () => unknown)() : v, () => {}],
  useReducer: (_r: unknown, v: unknown) => [v, () => {}],
}));
vi.mock('../lock/activity', () => ({ noteTouch: () => {} }));
vi.mock('../lock/lockStore', () => ({ isOpen: () => true }));

const { useDocEditor } = await import('./useDocEditor');

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`;
const HEAD = `![Front](cache-image:${id(1)} "header")`;
const PIC = `![a \\] b \\\\ c](cache-image:${id(2)})`;
const ATT = `![](cache-image:${id(3)} "attachment")`;
const DOC = [HEAD, '# Title', 'above', PIC, 'below', ATT].join('\n');

function open(body: string) {
  let saved: string | null = null;
  const editor = useDocEditor(body, (next) => void (saved = next));
  return { editor, saved: () => saved };
}

describe('images in the phone doc editor', () => {
  it('gives the body back as it was and shows the editor only the text', () => {
    const { editor, saved } = open(DOC);
    expect(editor.read()).toBe(DOC);
    expect(editor.lines).toEqual(['# Title', 'above', PIC, 'below']);
    expect(editor.frame).toMatchObject({ head: [HEAD], attach: [ATT] });
    expect(saved()).toBeNull();
  });

  it('typing above and below an image keeps every image line byte for byte', () => {
    const { editor, saved } = open(DOC);
    editor.activate(1);
    editor.enter(1);
    editor.onText(2, 'new above');
    editor.activate(4);
    editor.enter(4);
    editor.onText(5, 'new below');
    expect(saved()).toBe(
      [HEAD, '# Title', 'above', 'new above', PIC, 'below', 'new below', ATT].join('\n'),
    );
  });

  it('an image never takes the caret, and text under it is never joined to it', () => {
    const { editor, saved } = open(DOC);
    editor.activate(2);
    expect(editor.active).toBeNull();
    editor.activate(3, 0);
    editor.backspace(3);
    expect(saved()).toBeNull();
    expect(editor.active).toEqual({ row: 3, cell: -1 });
  });

  it('Backspace on an empty line under an image takes the line, not the image', () => {
    const { editor, saved } = open(`# T\n${PIC}\n\nend`);
    editor.activate(2);
    editor.backspace(2);
    expect(saved()).toBe(`# T\n${PIC}\nend`);
    expect(editor.active).toBeNull();
  });

  it('a tap under a last image gives a line to write on, saved once something is typed', () => {
    const { editor, saved } = open(`# T\n${PIC}\n${ATT}`);
    editor.focusEnd();
    expect(editor.active).toEqual({ row: 2, cell: -1 });
    expect(saved()).toBeNull();
    editor.onText(2, 'end');
    expect(saved()).toBe(`# T\n${PIC}\nend\n${ATT}`);
  });

  it('a pasted image line becomes its picture and lets go of the caret', () => {
    const { editor, saved } = open('# T\n');
    editor.activate(1);
    editor.onText(1, PIC);
    expect(saved()).toBe(`# T\n${PIC}`);
    expect(editor.active).toBeNull();
  });

  it('an image edit is announced and leaves the caret on its line', () => {
    const { editor, saved } = open(DOC);
    editor.activate(3, 2);
    const epoch = editor.epoch;
    const next = [HEAD, '# Title', 'above', 'below', ATT].join('\n');
    editor.write(next);
    expect(saved()).toBe(next);
    expect(editor.active).toEqual({ row: 2, cell: -1 });
    expect(editor.epoch).toBe(epoch);
  });

  it("another device's body takes its header and attachments along", () => {
    const { editor } = open(DOC);
    const next = `${HEAD}\n# Other\n${ATT}`;
    editor.reset(next);
    expect(editor.read()).toBe(next);
    expect(editor.lines).toEqual(['# Other']);
  });
});
