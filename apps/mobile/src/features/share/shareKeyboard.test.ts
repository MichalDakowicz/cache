import { describe, expect, it, vi } from 'vitest';
import { watchShareKeyboard } from './shareKeyboard';

const kb = vi.hoisted(() => ({
  up: undefined as object | undefined,
  window: (() => undefined) as (e: { front: boolean }) => void,
}));
vi.mock('react-native', () => ({
  Keyboard: { metrics: () => kb.up },
  DeviceEventEmitter: {
    emit: (name: string, e: { endCoordinates: object }) =>
      void (kb.up = name === 'keyboardDidShow' ? e.endCoordinates : undefined),
  },
}));
vi.mock('../../../modules/share-in', () => ({
  shareIn: {
    addListener: (_: string, fn: typeof kb.window) => ((kb.window = fn), { remove: () => {} }),
  },
}));

describe('the keyboard of a share window', () => {
  it('is reported gone once the last window goes, not while the next one is up', () => {
    kb.up = undefined;
    const first = watchShareKeyboard();
    const second = watchShareKeyboard();
    kb.up = { height: 300 };
    first();
    expect(kb.up).toBeDefined();
    // the window reported it again while closing
    second();
    expect(kb.up).toBeUndefined();
  });

  it('is reported gone as the window leaves, and back with it', () => {
    kb.up = undefined;
    const stop = watchShareKeyboard();
    kb.up = { height: 300 };
    kb.window({ front: false });
    // or the dock of the app behind stays away
    expect(kb.up).toBeUndefined();
    kb.window({ front: false });
    kb.window({ front: true });
    // or the card returns under the keyboard
    expect(kb.up).toEqual({ height: 300 });
    stop();
  });

  it('leaves Cache the keyboard it was typing with', () => {
    kb.up = { height: 280 };
    const stop = watchShareKeyboard();
    kb.up = { height: 300 };
    kb.window({ front: false });
    // or the text typed in Cache ends up under its keyboard
    expect(kb.up).toEqual({ height: 280 });
    kb.window({ front: true });
    expect(kb.up).toEqual({ height: 300 });
    stop();
    expect(kb.up).toEqual({ height: 280 });
  });
});
