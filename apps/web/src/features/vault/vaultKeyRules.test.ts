import { describe, expect, it } from 'vitest';
import { vaultKeyAction, type VaultKey, type VaultKeyScene } from './vaultKeyRules';

const key = (k: string, o: Partial<VaultKey> = {}): VaultKey => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  defaultPrevented: false,
  ...o,
});
const scene = (o: Partial<VaultKeyScene> = {}): VaultKeyScene => ({
  hasLogin: true,
  hasCode: true,
  live: true,
  overlayOpen: false,
  focusInVault: true,
  typing: false,
  textSelected: false,
  ...o,
});
const ctrl = { ctrlKey: true };
const alt = { altKey: true };

describe('vault shortcuts', () => {
  it('Alt T copies the one-time code only for a login that has one', () => {
    expect(vaultKeyAction(key('t', alt), scene())).toBe('copy-code');
    expect(vaultKeyAction(key('T', alt), scene())).toBe('copy-code');
    expect(vaultKeyAction(key('†', { ...alt, code: 'KeyT' }), scene())).toBe('copy-code');
    expect(vaultKeyAction(key('t', alt), scene({ hasCode: false }))).toBeNull();
    expect(vaultKeyAction(key('t'), scene())).toBeNull();
    expect(vaultKeyAction(key('t', alt), scene({ typing: true }))).toBeNull();
    expect(vaultKeyAction(key('t', alt), scene({ textSelected: true }))).toBeNull();
    expect(vaultKeyAction(key('t', alt), scene({ overlayOpen: true }))).toBeNull();
    expect(vaultKeyAction(key('t', alt), scene({ focusInVault: false }))).toBeNull();
    expect(vaultKeyAction(key('t', alt), scene({ live: false }))).toBeNull();
    expect(vaultKeyAction(key('t', { ...alt, repeat: true }), scene())).toBeNull();
    expect(vaultKeyAction(key('t', { ...alt, shiftKey: true }), scene())).toBeNull();
    expect(vaultKeyAction(key('t', { ...alt, ctrlKey: true }), scene())).toBeNull();
  });

  it('leaves Ctrl T to the browser, unless the platform also takes it', () => {
    expect(vaultKeyAction(key('t', ctrl), scene())).toBeNull();
    expect(vaultKeyAction(key('t', ctrl), scene(), false)).toBeNull();
    expect(vaultKeyAction(key('t', ctrl), scene(), true)).toBe('copy-code');
    expect(vaultKeyAction(key('T', { metaKey: true }), scene(), true)).toBe('copy-code');
    expect(vaultKeyAction(key('t', ctrl), scene({ hasCode: false }), true)).toBeNull();
    expect(vaultKeyAction(key('t', alt), scene(), true)).toBe('copy-code');
  });

  it('maps the keys', () => {
    expect(vaultKeyAction(key('c', ctrl), scene())).toBe('copy-password');
    expect(vaultKeyAction(key('B', ctrl), scene())).toBe('copy-username');
    expect(vaultKeyAction(key('Delete'), scene())).toBe('trash');
    expect(vaultKeyAction(key('c', { metaKey: true }), scene())).toBe('copy-password');
  });

  it('ignores a held key, so Del cannot trash a run of logins', () => {
    expect(vaultKeyAction(key('Delete', { repeat: true }), scene())).toBeNull();
    expect(vaultKeyAction(key('c', { ...ctrl, repeat: true }), scene())).toBeNull();
  });

  it('does nothing behind the palette, a menu or a sheet', () => {
    expect(vaultKeyAction(key('c', ctrl), scene({ overlayOpen: true }))).toBeNull();
    expect(vaultKeyAction(key('Delete'), scene({ overlayOpen: true }))).toBeNull();
  });

  it('does nothing when focus is outside the vault view', () => {
    expect(vaultKeyAction(key('Delete'), scene({ focusInVault: false }))).toBeNull();
  });

  it('leaves a plain copy of selected text alone, and typing alone', () => {
    expect(vaultKeyAction(key('c', ctrl), scene({ textSelected: true }))).toBeNull();
    expect(vaultKeyAction(key('Delete'), scene({ typing: true }))).toBeNull();
  });

  it('needs a selected login and a live session', () => {
    expect(vaultKeyAction(key('c', ctrl), scene({ hasLogin: false }))).toBeNull();
    expect(vaultKeyAction(key('Delete'), scene({ live: false }))).toBeNull();
  });

  it('ignores other keys, other modifiers and handled events', () => {
    expect(vaultKeyAction(key('x', ctrl), scene())).toBeNull();
    expect(vaultKeyAction(key('Delete', ctrl), scene())).toBeNull();
    expect(vaultKeyAction(key('c', { ...ctrl, shiftKey: true }), scene())).toBeNull();
    expect(vaultKeyAction(key('c', { ...ctrl, altKey: true }), scene())).toBeNull();
    expect(vaultKeyAction(key('Delete', { defaultPrevented: true }), scene())).toBeNull();
  });
});
