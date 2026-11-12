import { useEffect, useState } from 'react';
import type { Source } from '@cache/core';
import { readRow } from '../sync/writes';

const month = (iso: string): string => new Date(iso).toLocaleString('en', { month: 'long' });

/** The month each found item was last changed, read from this device's copy. */
export function useSourceMonths(sources: Source[]): Map<string, string> {
  const [months, setMonths] = useState(new Map<string, string>());
  useEffect(() => {
    let live = true;
    void Promise.all(
      sources.map(async (s) => {
        const row = await readRow(s.kind === 'note' ? 'notes' : 'docs', s.id).catch(() => null);
        return [s.id, row ? month(row.updated_at) : ''] as const;
      }),
    ).then((pairs) => live && setMonths(new Map(pairs.filter(([, m]) => m))));
    return () => {
      live = false;
    };
  }, [sources]);
  return months;
}
