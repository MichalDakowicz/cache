import { describe, expect, it } from 'vitest';
import {
  itemTitle,
  keepOtherLabel,
  keptOtherToast,
  primaryText,
  sheetSub,
  whoLabel,
} from './sheetText';

describe('split wording', () => {
  it('names the other device, or says so when it is not known', () => {
    expect(whoLabel('phone')).toBe('Phone');
    expect(whoLabel(null)).toBe('Other device');
    expect(keepOtherLabel('Phone')).toBe("Keep Phone's");
    expect(keepOtherLabel(null)).toBe("Keep the other device's");
    expect(keptOtherToast('Phone')).toBe("Kept Phone's version");
    expect(keptOtherToast(null)).toBe("Kept the other device's version");
  });

  it('says the other device was offline unless this computer made its edit offline', () => {
    expect(sheetSub('Phone', false)).toBe(
      'This computer and Phone both changed it while Phone was offline. Nothing is lost until you choose.',
    );
    expect(sheetSub('Phone', true)).toBe(
      'This computer and Phone both changed it while this computer was offline. Nothing is lost until you choose.',
    );
    expect(sheetSub(null, false)).toContain('while the other device was offline');
  });

  it('reads Keep both changes until the picks differ, then Keep selected', () => {
    expect(primaryText(true)).toEqual({ label: 'Keep both changes', toast: 'Merged both' });
    expect(primaryText(false)).toEqual({ label: 'Keep selected', toast: 'Kept your picks' });
  });

  it('names an item as the app shows it elsewhere', () => {
    expect(itemTitle('notes', 'Groceries\n- [ ] Rice', 'Groceries')).toBe('Groceries');
    expect(itemTitle('notes', '\n- [ ] Oat milk and more', '')).toBe('Oat milk and more');
    expect(itemTitle('docs', '# Plan\nbody', 'Plan')).toBe('Plan');
    expect(itemTitle('docs', '# Plan\nbody', '')).toBe('Plan');
  });
});
