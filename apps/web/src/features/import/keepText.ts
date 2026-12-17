import type { KeepRow } from '@cache/core';
import type { SheetModel } from './importText';

const notes = (n: number) => `${n} note${n === 1 ? '' : 's'}`;

const fresh = (rows: KeepRow[]): number => rows.filter((r) => !r.duplicate).length;

export interface KeepSheet {
  rows: KeepRow[];
  trashed: number;
  withImages: number;
}

export function keepSheet({ rows, trashed, withImages }: KeepSheet): SheetModel {
  return {
    title: `Import ${notes(fresh(rows))}`,
    rows: rows.map((r) => ({
      line: r.duplicate ? `${r.note.line} · already here` : r.note.line,
      duplicate: r.duplicate,
    })),
    notes: [
      ...(rows.some((r) => !r.duplicate && r.note.images.length)
        ? ['Images came along as headers']
        : []),
      ...(withImages ? [`${withImages} had images, not imported`] : []),
      ...(trashed
        ? [`${trashed} ${trashed === 1 ? 'was' : 'were'} in Keep's trash, not imported`]
        : []),
    ],
    canImport: fresh(rows) > 0,
  };
}

export const keepDoneText = (imported: number, already: number): string =>
  `Imported ${notes(imported)}${already ? ` · ${already} already here` : ''}`;
