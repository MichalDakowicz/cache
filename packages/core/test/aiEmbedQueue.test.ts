import { describe, expect, it, vi } from 'vitest';
import { createEmbedQueue } from '../src/ai/indexing/embedQueue';

function gate() {
  const open: (() => void)[] = [];
  const run = vi.fn<(table: string, id: string) => Promise<void>>(
    () => new Promise<void>((resolve) => open.push(resolve)),
  );
  return { run, open };
}

describe('embed queue', () => {
  it('keeps one embed in flight and runs the rest in order', async () => {
    const { run, open } = gate();
    const q = createEmbedQueue(run, vi.fn());
    q.add('notes', 'a');
    q.add('notes', 'b');
    q.add('docs', 'c');
    expect(run).toHaveBeenCalledTimes(1);
    open[0]!();
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
    open[1]!();
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(3));
    expect(run.mock.calls.map((c) => c[1] as string)).toEqual(['a', 'b', 'c']);
  });

  it('keeps going after an embed fails', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue(undefined);
    const q = createEmbedQueue(run, vi.fn());
    q.add('notes', 'a');
    q.add('notes', 'b');
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
  });

  it('drops a burst of more than three waiting rows and starts catch-up instead', async () => {
    const { run, open } = gate();
    const overflow = vi.fn();
    const q = createEmbedQueue(run, overflow);
    q.add('notes', 'a');
    q.add('notes', 'b');
    q.add('notes', 'c');
    q.add('notes', 'd');
    expect(overflow).not.toHaveBeenCalled();
    q.add('notes', 'e');
    expect(overflow).toHaveBeenCalledTimes(1);
    open[0]!();
    await new Promise((r) => setTimeout(r, 0));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('clear forgets what is waiting', async () => {
    const { run, open } = gate();
    const q = createEmbedQueue(run, vi.fn());
    q.add('notes', 'a');
    q.add('notes', 'b');
    q.clear();
    open[0]!();
    await new Promise((r) => setTimeout(r, 0));
    expect(run).toHaveBeenCalledTimes(1);
  });
});
