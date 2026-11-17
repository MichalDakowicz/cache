import { describe, expect, it } from 'vitest';
import { conflictText, primaryText } from './sheetText';

describe('the conflict words', () => {
  const phone = conflictText('phone');
  const computer = conflictText('computer');

  it('names this device in the head, the sentence and the buttons', () => {
    expect(phone.mineHead).toBe('This phone');
    expect(phone.keepMineLabel).toBe("Keep this phone's");
    expect(phone.keptMineToast).toBe("Kept this phone's version");
    expect(computer.mineHead).toBe('This computer');
    expect(computer.keepMineLabel).toBe("Keep this computer's");
  });

  it('claims an offline edit only for this device', () => {
    expect(phone.sheetSub('Home PC', true)).toBe(
      'This phone and Home PC both changed it while this phone was offline. Nothing is lost until you choose.',
    );
    expect(phone.sheetSub('Home PC', false)).toBe(
      'This phone and Home PC both changed it. Nothing is lost until you choose.',
    );
    expect(phone.sheetSub(null, false)).toContain('the other device');
  });

  it('names the other device, or the fallback', () => {
    expect(phone.whoLabel('home PC')).toBe('Home PC');
    expect(phone.whoLabel(null)).toBe('Other device');
    expect(phone.keepOtherLabel('Home PC')).toBe("Keep Home PC's");
    expect(phone.keepOtherLabel(null)).toBe("Keep the other device's");
  });

  it('reads "Keep selected" once a pick differs from where the boxes start', () => {
    expect(primaryText(true)).toBe('Keep both changes');
    expect(primaryText(false)).toBe('Keep selected');
  });
});
