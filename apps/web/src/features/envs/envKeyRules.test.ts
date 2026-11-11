import { describe, expect, it } from 'vitest';
import { envKeyAction, type EnvKey, type EnvKeyScene } from './envKeyRules';

const key = (k: string, over: Partial<EnvKey> = {}): EnvKey => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  defaultPrevented: false,
  ...over,
});
const scene = (over: Partial<EnvKeyScene> = {}): EnvKeyScene => ({
  onLine: true,
  onLineItself: true,
  live: true,
  overlayOpen: false,
  typing: false,
  textSelected: false,
  ...over,
});

describe('env key rules', () => {
  it('maps the four keys on a focused line', () => {
    expect(envKeyAction(key('c', { ctrlKey: true }), scene())).toBe('copy');
    expect(envKeyAction(key('C', { metaKey: true }), scene())).toBe('copy');
    expect(envKeyAction(key(' '), scene())).toBe('show');
    expect(envKeyAction(key('F2'), scene())).toBe('rename');
    expect(envKeyAction(key('Delete'), scene())).toBe('delete');
  });
  it('leaves a plain copy alone while text is selected', () => {
    expect(envKeyAction(key('c', { ctrlKey: true }), scene({ textSelected: true }))).toBeNull();
  });
  it('does not take Space from a button inside the line', () => {
    expect(envKeyAction(key(' '), scene({ onLineItself: false }))).toBeNull();
  });
  it('does nothing off a line, locked, behind a layer, typing, held or with Shift or Alt', () => {
    for (const over of [
      { onLine: false },
      { live: false },
      { overlayOpen: true },
      { typing: true },
    ]) {
      expect(envKeyAction(key('Delete'), scene(over))).toBeNull();
    }
    expect(envKeyAction(key('Delete', { repeat: true }), scene())).toBeNull();
    expect(envKeyAction(key('Delete', { shiftKey: true }), scene())).toBeNull();
    expect(envKeyAction(key('F2', { altKey: true }), scene())).toBeNull();
    expect(envKeyAction(key('Delete', { defaultPrevented: true }), scene())).toBeNull();
  });
  it('ignores other keys', () => {
    expect(envKeyAction(key('x'), scene())).toBeNull();
    expect(envKeyAction(key('x', { ctrlKey: true }), scene())).toBeNull();
  });
});
