import { describe, expect, it } from 'vitest';
import { afterMove } from './afterMove';

describe('afterMove', () => {
  it('runs the undo after the move has landed', async () => {
    const order: string[] = [];
    const move = new Promise<void>((resolve) =>
      setTimeout(() => {
        order.push('move');
        resolve();
      }, 5),
    );
    await afterMove(move, async () => void order.push('undo'));
    expect(order).toEqual(['move', 'undo']);
  });

  it('still runs the undo when the move failed', async () => {
    let undone = false;
    await afterMove(Promise.reject(new Error('disk')), async () => {
      undone = true;
    });
    expect(undone).toBe(true);
  });
});
