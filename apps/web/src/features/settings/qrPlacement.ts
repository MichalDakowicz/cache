import { breakpoints } from '@cache/tokens';
import { anchorOf, type PopAnchor } from '../vault/popPlacement';

/**
 * The box to place the Show QR popover against. Below the compact breakpoint a resize or a turn of
 * the phone reflows the page and moves the pill, so it is measured again; wider, the box taken
 * when the popover opened stays as it was.
 */
export function placementAnchor(
  opened: PopAnchor,
  measure: () => PopAnchor | null,
  viewportWidth: number,
): PopAnchor {
  if (viewportWidth > breakpoints.compact) return opened;
  const now = measure();
  return now ? anchorOf(now) : opened;
}
