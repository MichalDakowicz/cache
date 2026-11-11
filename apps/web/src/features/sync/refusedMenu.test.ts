import { describe, expect, it, vi } from 'vitest';
import { item, type MenuItem } from '../../ui/menuStore';
import { withRefusedItems } from './refusedMenu';

const head: MenuItem = { kind: 'head', text: 'Groceries' };
const menu = [head, item('copy', 'Copy text', undefined, () => undefined)];
const actions = { tryAgain: vi.fn(), discard: vi.fn() };

describe('withRefusedItems', () => {
  it('leaves the menu alone while nothing is refused', () => {
    expect(withRefusedItems(menu, false, 'notes', 'n1', actions)).toBe(menu);
  });

  it('puts Try again and Discard under the heading while refused', () => {
    const out = withRefusedItems(menu, true, 'notes', 'n1', actions);
    expect(out.map((m) => (m.kind === 'item' ? m.label : m.kind))).toEqual([
      'head',
      'Try again',
      'Discard',
      'separator',
      'Copy text',
    ]);
    const [, again, discard] = out;
    if (again?.kind === 'item') again.onSelect();
    if (discard?.kind === 'item') discard.onSelect();
    expect(actions.tryAgain).toHaveBeenCalledOnce();
    expect(actions.discard).toHaveBeenCalledWith('notes', 'n1');
  });
});
