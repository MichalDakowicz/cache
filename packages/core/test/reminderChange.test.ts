import { describe, expect, it } from 'vitest';
import { reminderChange } from '../src/noteWork/reminderChange';

const now = new Date(2026, 10, 10, 12, 0);

describe('reminderChange', () => {
  it('sets the reminder for a new line', () => {
    const at = reminderChange('Milk', 'Milk\nremind me tomorrow 9am', now);
    expect(at).toBe(new Date(2026, 10, 11, 9, 0).toISOString());
  });

  it('resets it when the line changes', () => {
    const at = reminderChange('remind me tomorrow 9am', 'remind me tomorrow 5pm', now);
    expect(at).toBe(new Date(2026, 10, 11, 17, 0).toISOString());
  });

  it('sends nothing when the line is unchanged', () => {
    expect(reminderChange('a\nremind me tomorrow 9am', 'ab\nremind me tomorrow 9am', now)).toBe(
      undefined,
    );
    expect(reminderChange('plain', 'plain more', now)).toBe(undefined);
  });

  it('clears it when the line is removed', () => {
    expect(reminderChange('Milk\nremind me tomorrow 9am', 'Milk', now)).toBeNull();
  });

  it('leaves it alone when the new line cannot be read yet', () => {
    expect(reminderChange('remind me tomorrow 9am', 'remind me soonish', now)).toBe(undefined);
  });
});
