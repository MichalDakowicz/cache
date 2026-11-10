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
