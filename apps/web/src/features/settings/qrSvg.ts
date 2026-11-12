export interface QrShape {
  /** Modules per side including the quiet zone: the viewBox is `0 0 size size`. */
  size: number;
  /** One filled rectangle per horizontal run of dark modules: no strokes, so edges stay crisp. */
  path: string;
}

/** The quiet zone a scanner needs around the code, in modules. */
export const QR_MARGIN = 4;

export function qrShape(
  count: number,
  isDark: (row: number, col: number) => boolean,
  margin = QR_MARGIN,
): QrShape {
  const parts: string[] = [];
  for (let row = 0; row < count; row++) {
    let col = 0;
    while (col < count) {
      if (!isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < count && isDark(row, col)) col++;
      const run = col - start;
      parts.push(`M${start + margin} ${row + margin}h${run}v1h-${run}z`);
    }
  }
  return { size: count + margin * 2, path: parts.join('') };
}
