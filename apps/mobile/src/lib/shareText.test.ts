import { describe, expect, it } from 'vitest';
import type { ViewRow } from '@cache/core';
import {
  nextShare,
  shareBody,
  shareHost,
  shareNotePlace,
  sharedText,
  shareView,
} from './shareText';

describe('the shared text', () => {
  it('puts a browser’s page title above the address, which stays', () => {
    const text = sharedText({ text: 'https://transitions.dev/x', subject: 'Easing reference' });
    expect(text).toBe('Easing reference\nhttps://transitions.dev/x');
    expect(shareHost(text)).toBe('transitions.dev');
  });

  it('does not repeat a title the text already holds, and takes a title alone', () => {
    expect(sharedText({ text: 'Road trip\r\nFriday', subject: 'Road trip' })).toBe(
      'Road trip\nFriday',
    );
    expect(sharedText({ text: '', subject: ' Two\nlines ' })).toBe('Two lines');
    expect(sharedText({ text: '  ', subject: '' })).toBe('');
  });

  it('puts pictures over the text as headers, and takes pictures alone', () => {
    const head = '![](cache-image:a "header")';
    expect(shareBody('words\n', ['a'])).toBe(`${head}\nwords`);
    expect(shareBody('  ', ['a'])).toBe(head);
  });

  it('cannot be saved when empty', () => {
    expect(shareBody(' \n ')).toBeNull();
    expect(shareBody('a\nb\n\n')).toBe('a\nb');
  });
});

describe('a second share while the card is open', () => {
  it('replaces untouched text', () => {
    expect(nextShare({ text: 'first', typed: false }, 'second').text).toBe('second');
  });

  it('keeps typed text and puts the newest under it', () => {
    const kept = nextShare({ text: 'mine', typed: true }, 'second');
    expect(kept).toEqual({ text: 'mine\n\nsecond', typed: true });
    expect(nextShare(kept, '').text).toBe('mine\n\nsecond');
  });
});

describe('a hostile body', () => {
  it('is trimmed without freezing the phone', () => {
    const start = Date.now();
    expect(shareBody(`${' '.repeat(100_000)}x`)).toContain('x');
    expect(Date.now() - start).toBeLessThan(500);
  });
});

describe('where a shared note goes', () => {
  const row = (id: string, isMain: boolean) =>
    ({ id, name: id, is_main: isMain, deleted_at: null }) as unknown as ViewRow;

  it('is the top of Main, whichever workspace is listed first', () => {
    expect(shareNotePlace([row('school', false), row('main', true)])).toEqual({
      workspace_id: 'main',
    });
  });

  it('is left to the server while Main is not on this phone', () => {
    expect(shareNotePlace([])).toEqual({});
  });
});

describe('the share window', () => {
  it('shows the lock first and the card only once open', () => {
    expect(shareView(true, 'locked')).toBe('lock');
    expect(shareView(true, 'open')).toBe('card');
    expect(shareView(true, 'checking')).toBe('nothing');
    expect(shareView(false, 'open')).toBe('nothing');
  });
});
