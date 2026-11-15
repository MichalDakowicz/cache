import type { Box } from '../notes/sheetMotion';

export const DOC_GROW_MS = 220;
export const DOC_SHRINK_MS = 140;
/** The card's corner radius: the clip starts and ends with it. */
const RADIUS = 14;
/** With no card the page opens from a centred box this share of its size. */
const CENTRE = 0.92;

export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** How far the box sits inside the page on each side; a side that sticks out counts as 0. */
export function insetOf(box: Box, page: Box): Inset {
  const out = (n: number) => Math.max(0, Math.round(n * 100) / 100);
  return {
    top: out(box.top - page.top),
    left: out(box.left - page.left),
    right: out(page.left + page.width - (box.left + box.width)),
    bottom: out(page.top + page.height - (box.top + box.height)),
  };
}

/** A centred box a little smaller than the page. */
export function centreInset(page: Box): Inset {
  const x = (page.width * (1 - CENTRE)) / 2;
  const y = (page.height * (1 - CENTRE)) / 2;
  return insetOf(
    { left: page.left + x, top: page.top + y, width: page.width - 2 * x, height: page.height - 2 * y },
    page,
  );
}

export const clip = (i: Inset, radius: number): string =>
  `inset(${i.top}px ${i.right}px ${i.bottom}px ${i.left}px round ${radius}px)`;

const FULL = clip({ top: 0, right: 0, bottom: 0, left: 0 }, 0);

type Frame = { clipPath?: string; opacity?: number; offset: number };

/** Opens out of the card's box (or a centred one) while the content fades in over the first 60%. */
export function growFrames(origin: Box | null, page: Box): Frame[] {
  const from = clip(origin ? insetOf(origin, page) : centreInset(page), origin ? RADIUS : 0);
  return [
    { clipPath: from, opacity: 0, offset: 0 },
    { opacity: 1, offset: 0.6 },
    { clipPath: FULL, opacity: 1, offset: 1 },
  ];
}

/** Closes onto the card's box (or sinks to the centre); the content is gone at 80%. */
export function shrinkFrames(card: Box | null, page: Box): Frame[] {
  const to = card ? insetOf(card, page) : centreInset(page);
  return [
    { clipPath: FULL, opacity: 1, offset: 0 },
    { opacity: 0, offset: 0.8 },
    { clipPath: clip(to, card ? RADIUS : 0), opacity: 0, offset: 1 },
  ];
}

