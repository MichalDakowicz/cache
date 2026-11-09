export interface Segment {
  text: string;
  hit: boolean;
}

/** Splits text so every occurrence of any term (case-insensitive) is its own hit segment. */
export function highlight(text: string, terms: string[]): Segment[] {
  const needles = terms.filter(Boolean); // terms are letters and digits only
  if (!needles.length) return [{ text, hit: false }];
  const parts = text.split(new RegExp(`(${needles.join('|')})`, 'iu'));
  return parts.map((part, i) => ({ text: part, hit: i % 2 === 1 })).filter((s) => s.text);
}

export function hasHit(text: string, terms: string[]): boolean {
  return highlight(text, terms).some((s) => s.hit);
}
