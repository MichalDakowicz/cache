export type Section = 'archive' | 'trash';

/** One section is open at a time: its label closes it, the other label switches to it. */
export const toggleSection = (open: Section | null, clicked: Section): Section | null =>
  open === clicked ? null : clicked;
