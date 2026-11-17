import { describe, expect, it } from 'vitest';
import { toggleSection } from './sectionRules';

describe('toggleSection', () => {
  it('opens one, switches to the other and closes on a second tap', () => {
    expect(toggleSection(null, 'archive')).toBe('archive');
    expect(toggleSection('archive', 'trash')).toBe('trash');
    expect(toggleSection('trash', 'trash')).toBeNull();
  });
});
