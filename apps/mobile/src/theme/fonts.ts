export type Weight = 400 | 500 | 600;

/**
 * The static Geist files are separate families on Android, so a weight is a family name. Geist Mono
 * ships regular and medium only; semibold falls back to medium.
 */
export function font(weight: Weight = 400, mono = false): string {
  if (mono) return weight === 400 ? 'GeistMono-Regular' : 'GeistMono-Medium';
  return weight === 400 ? 'Geist-Regular' : weight === 500 ? 'Geist-Medium' : 'Geist-SemiBold';
}

/** Em tracking from the tokens as pixels at a size. */
export const tracked = (em: number, size: number): number => Math.round(em * size * 100) / 100;
