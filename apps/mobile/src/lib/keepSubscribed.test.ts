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

describe('a stop that takes time', () => {
  it('waits for the old removal before subscribing again, once however often triggered', async () => {
    const order: string[] = [];
    let release: () => void = () => undefined;
    let n = 0;
    const subscribe = vi.fn(() => {
      const id = ++n;
      order.push(`sub${id}`);
      return () =>
        new Promise<void>((resolve) => {
          release = () => {
            order.push(`gone${id}`);
            resolve();
          };
        });
    });
    let fire: () => void = () => undefined;
    keepSubscribed(subscribe, [
      (f) => {
        fire = f;
        return () => undefined;
      },
    ]);
    fire();
    fire();
    expect(subscribe).toHaveBeenCalledTimes(1);
    release();
    await new Promise((r) => setTimeout(r, 0));
    expect(order).toEqual(['sub1', 'gone1', 'sub2']);
    expect(subscribe).toHaveBeenCalledTimes(2);
  });
});
