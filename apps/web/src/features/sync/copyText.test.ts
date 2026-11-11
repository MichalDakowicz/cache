import type { SyncEngine } from '@cache/core';
import { describe, expect, it } from 'vitest';
import { currentTexts, joinTexts } from './copyText';

describe('copy text', () => {
  it('joins texts with a blank line between them', () => {
    expect(joinTexts(['Groceries\n- Rice', 'Plan'])).toBe('Groceries\n- Rice\n\nPlan');
    expect(joinTexts(['one'])).toBe('one');
  });

  it("reads each row's current text and skips a row that is gone", async () => {
    const rows: Record<string, { body: string } | null> = {
      n1: { body: 'a' },
      n2: null,
      d1: { body: 'b' },
    };
    const engine = {
      row: (_: string, id: string) => Promise.resolve(rows[id]),
    } as unknown as SyncEngine;
    const refs = [
      { table: 'notes', id: 'n1' },
      { table: 'notes', id: 'n2' },
      { table: 'docs', id: 'd1' },
    ] as const;
    expect(await currentTexts(engine, refs)).toEqual(['a', 'b']);
  });
});
