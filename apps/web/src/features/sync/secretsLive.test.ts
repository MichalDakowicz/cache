import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTableDebounce, touchesAny } from './secretsLive';

afterEach(() => vi.useRealTimers());

describe('createTableDebounce', () => {
  it('reports the tables of a burst once, after it is quiet', () => {
    vi.useFakeTimers();
    const report = vi.fn();
    const debounce = createTableDebounce(report, 250);
    debounce.push('vault_items');
    vi.advanceTimersByTime(200);
    debounce.push('vault_history');
    debounce.push('vault_items');
    vi.advanceTimersByTime(249);
    expect(report).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(report).toHaveBeenCalledTimes(1);
    expect([...report.mock.calls[0]![0]].sort()).toEqual(['vault_history', 'vault_items']);
  });

  it('starts fresh after a report, and says nothing once cancelled', () => {
    vi.useFakeTimers();
    const report = vi.fn();
    const debounce = createTableDebounce(report, 250);
    debounce.push('env_files');
    vi.advanceTimersByTime(250);
    debounce.push('env_entries');
    vi.advanceTimersByTime(250);
    expect([...report.mock.calls[1]![0]]).toEqual(['env_entries']);
    debounce.push('env_projects');
    debounce.cancel();
    vi.advanceTimersByTime(1000);
    expect(report).toHaveBeenCalledTimes(2);
  });
});

describe('touchesAny', () => {
  const env = ['env_projects', 'env_files', 'env_entries'] as const;

  it('ignores vault tables for the env tree', () => {
    expect(touchesAny(new Set(['vault_items', 'vault_history']), env)).toBe(false);
  });

  it('fires when any env table is among the changed ones', () => {
    expect(touchesAny(new Set(['vault_items', 'env_files']), env)).toBe(true);
  });
});
