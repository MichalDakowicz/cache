import type { CheckedLogin } from '@cache/core';

const logins = (n: number) => `${n} login${n === 1 ? '' : 's'}`;

export const newCount = (rows: CheckedLogin[]): number => rows.filter((r) => !r.duplicate).length;

export const sheetTitle = (rows: CheckedLogin[]): string => `Import ${logins(newCount(rows))}`;

/** "title · username", or just the title when the login has no username. */
export function lineOf({ login, duplicate }: CheckedLogin): string {
  const text = login.username ? `${login.title} · ${login.username}` : login.title;
  return duplicate ? `${text} · already here` : text;
}

export function doneText(imported: number, already: number): string {
  return `Imported ${logins(imported)}${already ? ` · ${already} already here` : ''}`;
}

export const stoppedText = (imported: number, total: number): string =>
  `Imported ${imported} of ${logins(total)} · Could not reach the server`;

/** What the sheet shows, whatever is being imported. */
export interface SheetModel {
  title: string;
  rows: { line: string; duplicate: boolean }[];
  /** Lines under the list, only those that apply. */
  notes: string[];
  canImport: boolean;
}

export const loginSheet = (rows: CheckedLogin[]): SheetModel => ({
  title: sheetTitle(rows),
  rows: rows.map((r) => ({ line: lineOf(r), duplicate: r.duplicate })),
  notes: [],
  canImport: newCount(rows) > 0,
});
