import { expect, it } from 'vitest';
import { isPrimary, pointInBoxes } from './primaryButton';

it('is the main button only, and not a Ctrl+click on a Mac', () => {
  expect([0, 1, 2].map((button) => isPrimary({ button }, false))).toEqual([true, false, false]);
  expect(isPrimary({ button: 0, ctrlKey: true }, true)).toBe(false);
  expect(isPrimary({ button: 0, ctrlKey: true }, false)).toBe(true);
});

it('finds a point inside selection boxes', () => {
  const boxes = [{ left: 0, right: 10, top: 0, bottom: 10 }];
  expect(pointInBoxes(boxes, 5, 5)).toBe(true);
  expect(pointInBoxes(boxes, 11, 5)).toBe(false);
});
