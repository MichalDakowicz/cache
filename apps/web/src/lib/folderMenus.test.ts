import { describe, expect, it, vi } from 'vitest';
import { folderMenu } from './folderMenus';

describe('the menu of a folder pill', () => {
  it('offers Rename and a danger Delete…, headed by the name', () => {
    const menu = folderMenu({ name: 'Maths' }, vi.fn(), vi.fn());
    expect(menu[0]).toEqual({ kind: 'head', text: 'Maths' });
    expect(menu.flatMap((m) => (m.kind === 'item' ? [[m.label, m.keys, m.danger]] : []))).toEqual([
      ['Rename', 'F2', false],
      ['Delete…', 'Del', true],
    ]);
  });
  it('heads an unnamed folder as Folder and runs what it was given', () => {
    const [rename, remove] = [vi.fn(), vi.fn()];
    const menu = folderMenu({ name: '' }, rename, remove);
    expect(menu[0]).toEqual({ kind: 'head', text: 'Folder' });
    menu.forEach((m) => m.kind === 'item' && m.onSelect());
    expect(rename).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
  });
});
