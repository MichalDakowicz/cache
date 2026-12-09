// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { OVERLAYS, overSheetOpen, overlayOpen } from './overlays';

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

  it('does not count a sheet scrim over a sheet, but does count what sits on top of it', () => {
    const page = (html: string) => {
      const el = document.createElement('div');
      el.innerHTML = html;
      return el;
    };
    expect(overSheetOpen(page('<div class="scrim show"></div>'), () => false)).toBe(false);
    for (const top of ['palette show', 'pop show', 'ctx show']) {
      expect(
        overSheetOpen(
          page(`<div class="scrim show"></div><div class="${top}"></div>`),
          () => false,
        ),
      ).toBe(true);
    }
    expect(overSheetOpen(page('<div aria-modal="true"></div>'), () => false)).toBe(true);
    expect(overSheetOpen(page(''), () => true)).toBe(true);
  });
});
