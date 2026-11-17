import { describe, expect, it } from 'vitest';
import { createInflight } from './inflight';

describe('createInflight', () => {
  it('is idle at once when nothing runs', async () => {
    await createInflight().idle(1000);
  });

  it('waits for a running call', async () => {
    const flight = createInflight();
    let release: () => void = () => undefined;
    const running = flight.track(() => new Promise<void>((r) => (release = r)));
    let idle = false;
    void flight.idle(1000).then(() => (idle = true));
    await new Promise((r) => setTimeout(r, 5));
    expect(idle).toBe(false);
    release();
    await running;
    await new Promise((r) => setTimeout(r, 10));
    expect(idle).toBe(true);
  });

  it('gives up waiting after the cap', async () => {
    const flight = createInflight();
    void flight.track(() => new Promise<void>(() => undefined));
    const started = Date.now();
    await flight.idle(20);
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('refuses new calls once refused and passes results and errors through', async () => {
    const flight = createInflight();
    expect(await flight.track(async () => 5)).toBe(5);
    await expect(flight.track(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    flight.refuse();
    await expect(flight.track(async () => 1)).rejects.toThrow('Forgotten');
  });
});
