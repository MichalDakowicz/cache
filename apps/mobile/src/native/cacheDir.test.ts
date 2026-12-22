import { describe, expect, it, vi } from 'vitest';

const present = new Set(['pasted-images', 'ImagePicker', 'ImageManipulator', 'share-in', 'other']);
const stuck = new Set<string>();
vi.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {},
  Directory: class {
    constructor(
      _base: string,
      private name: string,
    ) {}
    get exists() {
      return present.has(this.name);
    }
    delete() {
      if (stuck.has(this.name)) throw new Error('busy');
      present.delete(this.name);
    }
  },
}));

const { clearImageTemp } = await import('./cacheDir');

describe('the image wipe of a sign-out', () => {
  it("empties the picker's and the camera's copies along with pasted and shared pictures", () => {
    stuck.add('ImagePicker');
    expect(clearImageTemp()).toBe(false);
    expect([...present]).toEqual(['ImagePicker', 'other']);
    stuck.clear();
    expect(clearImageTemp()).toBe(true);
    expect([...present]).toEqual(['other']);
  });
});
