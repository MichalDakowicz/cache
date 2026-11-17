import { describe, expect, it } from 'vitest';
import { createEpoch } from './epoch';

describe('createEpoch', () => {
  it('is live at first', () => {
    expect(createEpoch().forgotten()).toBe(false);
  });

  it('refuses from the forget until the next start', () => {
    const epoch = createEpoch();
    epoch.forget();
    expect(epoch.forgotten()).toBe(true);
    epoch.start();
    expect(epoch.forgotten()).toBe(false);
  });

  it('counts each forget so an older run can tell it is over', () => {
    const epoch = createEpoch();
    const mine = epoch.generation();
    epoch.forget();
    epoch.start();
    expect(epoch.generation()).not.toBe(mine);
  });
});
