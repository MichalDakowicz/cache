// Rasterize design/icon/icon.svg locally with Playwright's headless Chromium (npx playwright-core install chromium-headless-shell,
// or point CACHE_BROWSER at a Chrome/Chromium binary); nothing is redrawn
// and nothing leaves the machine. Output goes to apps/web/public/.
import { chromium } from 'playwright-core';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'design/icon/icon.svg');
const out = join(root, 'apps/web/public');

const svg = await readFile(source, 'utf8');
const sizes = [16, 32, 48, 180, 192, 512];

const browser = await chromium.launch(
  process.env.CACHE_BROWSER ? { executablePath: process.env.CACHE_BROWSER } : {},
);
const frames = new Map();
try {
  const page = await browser.newPage();
  for (const size of sizes) {
    const data = await page.evaluate(
      async ({ svg, size }) => {
        const image = new Image();
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        canvas.getContext('2d').drawImage(image, 0, 0, size, size);
        return canvas.toDataURL('image/png').split(',')[1];
      },
      { svg, size },
    );
    frames.set(size, Buffer.from(data, 'base64'));
  }
} finally {
  await browser.close();
}

await mkdir(out, { recursive: true });
const written = [];
const write = async (name, data) => {
  await writeFile(join(out, name), data);
  written.push(name);
};

await write('apple-touch-icon.png', frames.get(180));
await write('icon-192.png', frames.get(192));
await write('icon-512.png', frames.get(512));

const ico = [16, 32, 48].map((size) => ({ size, buffer: frames.get(size) }));
const directory = Buffer.alloc(6 + 16 * ico.length);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(ico.length, 4);
let offset = directory.length;
for (const [i, { size, buffer }] of ico.entries()) {
  const entry = 6 + i * 16;
  directory[entry] = directory[entry + 1] = size;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(buffer.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += buffer.length;
}
await write('favicon.ico', Buffer.concat([directory, ...ico.map((f) => f.buffer)]));

await copyFile(source, join(out, 'favicon.svg'));
written.push('favicon.svg');

const manifest = {
  name: 'Cache',
  short_name: 'Cache',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
  start_url: '/',
  display: 'standalone',
  background_color: '#0A0A0B',
  theme_color: '#0A0A0B',
};
await write('site.webmanifest', `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`Wrote to apps/web/public: ${written.join(', ')}`);
