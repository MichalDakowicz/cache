// Renders design/icon/icon.svg (full tile) and design/icon/logo.svg (glyph only) into
// apps/mobile/assets with resvg (local, no network); nothing is redrawn.
import { Resvg } from '@resvg/resvg-js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const out = resolve(here, '../assets');
const tile = await readFile(join(root, 'design/icon/icon.svg'), 'utf8');
const logo = await readFile(join(root, 'design/icon/logo.svg'), 'utf8');

const SIZE = 1024;
// Adaptive icons are cropped to a circle/squircle: keep the glyph inside the 66/108 safe zone.
const GLYPH = Math.round(SIZE * 0.56);
const OFFSET = (SIZE - GLYPH) / 2;
const inner = logo
  .replace(/<\?xml[^>]*\?>/, '')
  .replace('<svg ', `<svg x="${OFFSET}" y="${OFFSET}" width="${GLYPH}" height="${GLYPH}" `);
const glyph = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${inner}</svg>`;

const png = (svg) => new Resvg(svg, { fitTo: { mode: 'width', value: SIZE } }).render().asPng();

await mkdir(out, { recursive: true });
await writeFile(join(out, 'icon.png'), png(tile));
await writeFile(join(out, 'adaptive-foreground.png'), png(glyph));
await writeFile(join(out, 'adaptive-monochrome.png'), png(glyph));
console.log(
  'Wrote icon.png, adaptive-foreground.png, adaptive-monochrome.png to apps/mobile/assets',
);
