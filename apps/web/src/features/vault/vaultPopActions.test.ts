import { afterEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock('../../lib/nav', () => nav);

const { menuPops, registerDraft } = await import('./vaultPopActions');
const { dropVaultPop, vaultPopSnapshot } = await import('./vaultPopStore');
const { vaultHash } = await import('../../lib/route');

afterEach(() => {
  dropVaultPop();
  nav.navigate.mockReset();
});

describe('the menu opens popovers for the login it was opened on', () => {
  it('selects that login first, then opens the generator for it', () => {
    menuPops.generate('b');
    expect(nav.navigate).toHaveBeenCalledWith(vaultHash('b'));
    expect(vaultPopSnapshot()).toMatchObject({
      open: true,
      kind: 'generate',
      purpose: 'save',
      itemId: 'b',
      atPoint: true,
    });
  });
  it('does the same for the history', () => {
    menuPops.history('b');
    expect(nav.navigate).toHaveBeenCalledWith(vaultHash('b'));
    expect(vaultPopSnapshot()).toMatchObject({ kind: 'history', itemId: 'b' });
  });
  it('while that login is being edited the generator fills the draft instead', () => {
    const use = vi.fn();
    const focus = vi.fn(() => null);
    const off = registerDraft({ id: 'b', use, focus });
    menuPops.generate('b');
    const pop = vaultPopSnapshot();
    expect(pop).toMatchObject({ purpose: 'draft', itemId: null });
    pop?.use?.('fake-1');
    expect(use).toHaveBeenCalledWith('fake-1');
    expect(pop?.returnFocus).toBe(focus);
    off();
    expect(vaultPopSnapshot()).toBeNull();
  });
  it('another login than the one edited still saves onto its own login', () => {
    const off = registerDraft({ id: 'a', use: vi.fn(), focus: () => null });
    menuPops.generate('b');
    expect(vaultPopSnapshot()).toMatchObject({ purpose: 'save', itemId: 'b' });
    off();
  });
  it('a form that is gone no longer takes the generator', () => {
    registerDraft({ id: 'b', use: vi.fn(), focus: () => null })();
    menuPops.generate('b');
    expect(vaultPopSnapshot()).toMatchObject({ purpose: 'save' });
  });
});
