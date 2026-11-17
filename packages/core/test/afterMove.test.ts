import { describe, expect, it } from 'vitest';
import { afterMove } from '../src/noteWork/afterMove';

describe('afterMove', () => {
  it('runs the undo only once the move has finished', async () => {
    const log: string[] = [];
    let finish: () => void = () => undefined;
    const move = new Promise<void>((resolve) => {
      finish = () => {
        log.push('moved');
        resolve();
      };
    });
    const undone = afterMove(move, async () => void log.push('undone'));
    await Promise.resolve();
    expect(log).toEqual([]);
    finish();
    await undone;
    expect(log).toEqual(['moved', 'undone']);
  });

  it('still undoes when the move failed', async () => {
    let ran = false;
    await afterMove(Promise.reject(new Error('offline')), async () => void (ran = true));
    expect(ran).toBe(true);
  });
});
