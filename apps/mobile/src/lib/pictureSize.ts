/** A small still is enough for a QR code and keeps the JS decode short. */
export const FALLBACK_SIZE = '640x480';
const MIN_SIDE = 480;

/** The smallest "WxH" whose shorter side is still at least 480 px; the fallback when none is. */
export function pickPictureSize(sizes: string[]): string {
  let best: { size: string; area: number } | null = null;
  for (const size of sizes) {
    const m = /^(\d+)x(\d+)$/.exec(size);
    if (!m) continue;
    const w = Number(m[1]);
    const h = Number(m[2]);
    if (Math.min(w, h) < MIN_SIDE) continue;
    if (!best || w * h < best.area) best = { size, area: w * h };
  }
  return best?.size ?? FALLBACK_SIZE;
}
