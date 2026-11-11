import { describe, expect, it } from 'vitest';
import type { SyncConflict } from '@cache/core';
import { sheetModel } from './sheetModel';

const base: SyncConflict = {
  table: 'notes',
  id: 'n1',
  mine: 'Groceries\n- [ ] Coffee beans',
  theirs: 'Groceries\n- [ ] Coffee beans — the dark roast',
  base: 'Groceries\n- [ ] Coffee beans',
  theirsUpdatedAt: 'u',
  editedBy: 'dev',
  mineOffline: false,
  at: 't',
};

describe('sheetModel', () => {
  it('builds the drawn sheet for a known device', () => {
    const m = sheetModel(base, null, 'Phone');
    expect(m.heading).toBe('Groceries was edited in two places');
    expect(m.keepOther).toBe("Keep Phone's");
    expect(m.rows.map((r) => r.who)).toEqual(['', 'This computer', 'Phone']);
  });

  it('diffs the text this computer shows now, not the text of the moment of the clash', () => {
    const m = sheetModel(base, { title: 'Groceries', body: 'Groceries\n- [ ] Tea' }, null);
    expect(m.rows.find((r) => r.kind === 'del')?.text).toBe('Tea');
    expect(m.rows.find((r) => r.kind === 'add')?.who).toBe('Other device');
    expect(m.keepOther).toBe("Keep the other device's");
  });
});
