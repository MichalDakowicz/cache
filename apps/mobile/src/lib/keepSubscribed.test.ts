import { describe, expect, it, vi } from 'vitest';
import { keepSubscribed } from './keepSubscribed';

function setup(failFirst = false) {
  let fire: () => void = () => undefined;
  const stops: ReturnType<typeof vi.fn>[] = [];
  let calls = 0;
  const subscribe = vi.fn(() => {
    if (failFirst && calls++ === 0) throw new Error('no socket');
    const stop = vi.fn();
    stops.push(stop);
    return stop;
  });
  const off = vi.fn();
  const stop = keepSubscribed(subscribe, [
    (f) => {
      fire = f;
      return off;
    },
  ]);
  return { subscribe, stops, stop, off, fire: () => fire() };
}

describe('keeping a live subscription', () => {
  it('subscribes at once and again, after stopping the old one, on every trigger', () => {
    const s = setup();
    expect(s.subscribe).toHaveBeenCalledTimes(1);
    s.fire();
    expect(s.stops[0]).toHaveBeenCalledTimes(1);
    expect(s.subscribe).toHaveBeenCalledTimes(2);
  });

  it('tries again on the next trigger when the first subscribe threw', () => {
    const s = setup(true);
    expect(s.stops).toHaveLength(0);
    s.fire();
    expect(s.stops).toHaveLength(1);
  });

  it('stops the subscription and the triggers, and ignores a trigger afterwards', () => {
    const s = setup();
    s.stop();
    expect(s.stops[0]).toHaveBeenCalledTimes(1);
    expect(s.off).toHaveBeenCalledTimes(1);
    s.fire();
    expect(s.subscribe).toHaveBeenCalledTimes(1);
  });
});
