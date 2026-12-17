/** GIFs and animated WebP/AVIF keep their frames: their display copy is the file itself. */
export function isAnimated(mime: string, head: Uint8Array): boolean {
  if (mime === 'image/gif') return true;
  const text = (at: number) => String.fromCharCode(...head.subarray(at, at + 4));
  // the VP8X chunk's animation flag
  if (mime === 'image/webp') return text(12) === 'VP8X' && ((head[20] ?? 0) & 0x02) !== 0;
  if (mime !== 'image/avif' || text(4) !== 'ftyp') return false;
  // an image sequence names the 'avis' brand, major or compatible
  const end = Math.min(head.length, new DataView(head.buffer, head.byteOffset).getUint32(0));
  for (let at = 8; at + 4 <= end; at += 4) if (text(at) === 'avis') return true;
  return false;
}
