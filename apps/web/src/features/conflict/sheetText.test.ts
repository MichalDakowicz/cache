import { describe, expect, it } from 'vitest';
import { itemTitle } from '@cache/core';
import { keepOtherLabel, keptOtherToast, primaryText, sheetSub, whoLabel } from './sheetText';

describe('split wording', () => {
  it('names the other device, or says so when it is not known', () => {
    expect(whoLabel('phone')).toBe('Phone');
    expect(whoLabel(null)).toBe('Other device');
    expect(keepOtherLabel('Phone')).toBe("Keep Phone's");
    expect(keepOtherLabel(null)).toBe("Keep the other device's");
    expect(keptOtherToast('Phone')).toBe("Kept Phone's version");
    expect(keptOtherToast(null)).toBe("Kept the other device's version");
  });

  it('claims offline only for this computer, never for the other device', () => {
    expect(sheetSub('Phone', false)).toBe(
      'This computer and Phone both changed it. Nothing is lost until you choose.',
    );
    expect(sheetSub('Phone', true)).toBe(
      'This computer and Phone both changed it while this computer was offline. Nothing is lost until you choose.',
    );
    expect(sheetSub(null, false)).toBe(
      'This computer and the other device both changed it. Nothing is lost until you choose.',
    );
  });

  it('reads Keep both changes until the picks differ, then Keep selected', () => {
    expect(primaryText(true)).toBe('Keep both changes');
    expect(primaryText(false)).toBe('Keep selected');
  });

  it('names an item as the app shows it elsewhere', () => {
    expect(itemTitle('notes', 'Groceries\n- [ ] Rice', 'Groceries')).toBe('Groceries');
    expect(itemTitle('notes', '\n- [ ] Oat milk and more', '')).toBe('Oat milk and more');
    expect(itemTitle('docs', '# Plan\nbody', 'Plan')).toBe('Plan');
    expect(itemTitle('docs', '# Plan\nbody', '')).toBe('Plan');
  });
});
