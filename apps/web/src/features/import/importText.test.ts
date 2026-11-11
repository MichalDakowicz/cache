import { describe, expect, it } from 'vitest';
import type { CheckedLogin } from '@cache/core';
import { doneText, lineOf, newCount, sheetTitle, stoppedText } from './importText';

const row = (title: string, username: string, duplicate: boolean): CheckedLogin => ({
  login: { title, username, password: 'fake-pass-1', url: '', notes: '', totp: '' },
  duplicate,
});

describe('import text', () => {
  it('counts only the new ones in the title', () => {
    const rows = [row('A', 'u', false), row('B', 'u', true)];
    expect(newCount(rows)).toBe(1);
    expect(sheetTitle(rows)).toBe('Import 1 login');
    expect(sheetTitle([row('B', 'u', true)])).toBe('Import 0 logins');
    expect(sheetTitle([row('A', '', false), row('B', '', false)])).toBe('Import 2 logins');
  });
  it('writes a line per login and suffixes duplicates', () => {
    expect(lineOf(row('Mail', 'qa-user@example.test', false))).toBe('Mail · qa-user@example.test');
    expect(lineOf(row('Mail', '', false))).toBe('Mail');
    expect(lineOf(row('Mail', 'u', true))).toBe('Mail · u · already here');
  });
  it('words the toasts', () => {
    expect(doneText(12, 3)).toBe('Imported 12 logins · 3 already here');
    expect(doneText(1, 0)).toBe('Imported 1 login');
    expect(stoppedText(2, 5)).toBe('Imported 2 of 5 logins · Could not reach the server');
  });
});
