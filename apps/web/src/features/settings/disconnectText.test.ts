import { describe, expect, it } from 'vitest';
import { disconnectHeading } from './disconnectText';

describe('disconnectHeading', () => {
  it('counts the edits and agrees with the number', () => {
    expect(disconnectHeading(2)).toBe("2 edits haven't synced");
    expect(disconnectHeading(1)).toBe("1 edit hasn't synced");
    expect(disconnectHeading(12)).toBe("12 edits haven't synced");
  });
});
