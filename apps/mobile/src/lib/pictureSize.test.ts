import { describe, expect, it } from 'vitest';
import { FALLBACK_SIZE, pickPictureSize } from './pictureSize';

describe('pickPictureSize', () => {
  it('takes the smallest size that is still 480p', () => {
    expect(pickPictureSize(['4000x3000', '1280x720', '640x480', '320x240', '800x600'])).toBe(
      '640x480',
    );
    expect(pickPictureSize(['1920x1080', '1280x720', '176x144'])).toBe('1280x720');
  });

  it('falls back when nothing fits or the list is odd', () => {
    expect(pickPictureSize([])).toBe(FALLBACK_SIZE);
    expect(pickPictureSize(['320x240', 'high', ''])).toBe(FALLBACK_SIZE);
  });
});
