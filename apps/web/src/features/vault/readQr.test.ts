import { describe, expect, it } from 'vitest';
import { fitSize } from './readQr';

describe('fitting an image for decoding', () => {
  it('keeps a small image as it is', () => {
    expect(fitSize(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });
  it('scales the longest side down, keeping the shape', () => {
    expect(fitSize(4000, 2000, 2000)).toEqual({ width: 2000, height: 1000 });
    expect(fitSize(1000, 5000, 2000)).toEqual({ width: 400, height: 2000 });
  });
  it('never returns an empty side', () => {
    expect(fitSize(10000, 1, 2000)).toEqual({ width: 2000, height: 1 });
  });
});
