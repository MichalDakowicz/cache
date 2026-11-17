import { describe, expect, it } from 'vitest';
import { DISCONNECT_HINT } from './connectionText';
import { disconnectHeading, disconnectHint } from './disconnectText';

describe('disconnectHeading', () => {
  it('counts the edits', () => {
    expect(disconnectHeading(2)).toBe("2 edits haven't synced");
    expect(disconnectHeading(1)).toBe("1 edit hasn't synced");
  });
});

describe('disconnectHint', () => {
  it('says how many edits are waiting', () => {
    expect(disconnectHint(3)).toBe('3 edits waiting to sync');
    expect(disconnectHint(1)).toBe('1 edit waiting to sync');
  });

  it('says what Disconnect does when nothing waits', () => {
    expect(disconnectHint(0)).toBe(DISCONNECT_HINT);
  });
});
