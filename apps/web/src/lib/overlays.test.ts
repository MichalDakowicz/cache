import { describe, expect, it } from 'vitest';
import { OVERLAYS, overlayOpen } from './overlays';

const root = (found: boolean) => ({ querySelector: () => (found ? ({} as Element) : null) });

describe('overlay check', () => {
  it('covers every layer the vault and envs keys step back for', () => {
    for (const layer of ['.palette.show', '.scrim.show', '.pop.show', '.ctx.show']) {
      expect(OVERLAYS.split(', ')).toContain(layer);
    }
    expect(OVERLAYS.split(', ')).toContain('[aria-modal="true"]');
  });
  it('is open for a layer in the page or an open menu', () => {
    expect(overlayOpen(root(true), () => false)).toBe(true);
    expect(overlayOpen(root(false), () => true)).toBe(true);
    expect(overlayOpen(root(false), () => false)).toBe(false);
  });
});
