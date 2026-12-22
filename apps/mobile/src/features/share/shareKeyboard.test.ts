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
    kb.up = { height: 300 };
    const first = watchShareKeyboard();
    const second = watchShareKeyboard();
    first();
    expect(kb.up).toBeDefined();
    // the window reported it again while closing
    second();
    expect(kb.up).toBeUndefined();
  });

  it('is reported gone as the window leaves, and back with it', () => {
    kb.up = { height: 300 };
    const stop = watchShareKeyboard();
    kb.window({ front: false });
    // or the dock of the app behind stays away
    expect(kb.up).toBeUndefined();
    kb.window({ front: false });
    kb.window({ front: true });
    // or the card returns under the keyboard
    expect(kb.up).toEqual({ height: 300 });
    stop();
  });
});
