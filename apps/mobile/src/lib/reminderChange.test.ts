import { describe, expect, it } from 'vitest';
import { reminderChange } from './reminderChange';

describe('reminderChange', () => {
  it('leaves the reminder alone for an ordinary save', () => {
    expect(reminderChange('Title\nwords', 'Title\nmore words')).toBeUndefined();
  });

  it('clears it when the remind line is taken out', () => {
    expect(reminderChange('Title\nremind me tomorrow at 9', 'Title')).toBeNull();
  });
});
