// HTML helpers shared by the functions that read web pages. Pure, no imports, so vitest can load
// this file as it is.

export const MAX_TITLE = 300;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
};

export function decodeEntities(s: string): string {
  return s.replace(
    /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi,
    (all: string, dec?: string, hex?: string, name?: string) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? all;
      const cp = dec ? parseInt(dec, 10) : parseInt(hex ?? '', 16);
      const ok = cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff);
      return ok ? String.fromCodePoint(cp) : all;
    },
  );
}

export function isHtmlType(contentType: string): boolean {
  return /^\s*(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType);
}

function validLabel(label: string | undefined): string | null {
  if (!label) return null;
  try {
    return new TextDecoder(label.trim()).encoding;
  } catch {
    return null;
  }
}

/** Charset from the Content-Type header, else a meta tag in the first 1 KB, else utf-8. */
export function sniffCharset(contentType: string, head: Uint8Array): string {
  const fromHeader = validLabel(/charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType)?.[1]);
  if (fromHeader) return fromHeader;
  const ascii = new TextDecoder('latin1').decode(head.subarray(0, 1024));
  for (const tag of ascii.match(/<meta\b[^>]*>/gi) ?? []) {
    const label = validLabel(/charset\s*=\s*["']?([\w.:-]+)/i.exec(tag)?.[1]);
    if (label) return label;
  }
  return 'utf-8';
}

export function decodeHtml(bytes: Uint8Array, contentType: string): string {
  return new TextDecoder(sniffCharset(contentType, bytes), { fatal: false }).decode(bytes);
}

function clean(raw: string): string | null {
  const t = decodeEntities(raw).replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE).trim();
  return t || null;
}

// Pages are hostile input: everything below walks the text once with indexOf instead of lazy
// regular expressions, which go quadratic on thousands of unclosed tags or comments.

type TagName = { name: string; closing: boolean; nameEnd: number };

/** The tag name at html[i] === '<' (lower case), or null when it does not start a tag. */
function tagName(html: string, i: number): TagName | null {
  const closing = html[i + 1] === '/';
  const from = i + (closing ? 2 : 1);
  const m = /^[a-zA-Z][a-zA-Z0-9]*/.exec(html.slice(from, from + 24));
  return m ? { name: m[0].toLowerCase(), closing, nameEnd: from + m[0].length } : null;
}

/** The index of `</name` at or after `from`, or -1. */
function closeOf(html: string, from: number, name: string): number {
  for (let j = html.indexOf('</', from); j >= 0; j = html.indexOf('</', j + 2)) {
    const t = tagName(html, j);
    if (t?.closing && t.name === name) return j;
  }
  return -1;
}

export function extractTitle(html: string): string | null {
  let fallback: string | null = null;
  let noMoreTitles = false;
  let i = html.indexOf('<');
  while (i >= 0) {
    const t = tagName(html, i);
    if (!t || t.closing) {
      i = html.indexOf('<', i + 1);
      continue;
    }
    const gt = html.indexOf('>', t.nameEnd);
    if (gt < 0) break;
    if (t.name === 'meta') {
      const tag = html.slice(i, gt + 1);
      if (/\b(?:property|name)\s*=\s*["']?og:title["']?/i.test(tag)) {
        const c = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
        const og = c ? clean(c[1] ?? c[2] ?? c[3] ?? '') : null;
        if (og) return og;
      }
    } else if (t.name === 'title' && fallback === null && !noMoreTitles) {
      const close = closeOf(html, gt + 1, 'title');
      if (close < 0) noMoreTitles = true;
      else fallback = clean(html.slice(gt + 1, close));
    }
    i = html.indexOf('<', gt + 1);
  }
  return fallback;
}

const DROPPED = new Set(
  'script style noscript svg nav header footer aside form template iframe'.split(' '),
);
const BLOCKS = new Set(
  'p div li h1 h2 h3 h4 h5 h6 tr section article main blockquote pre ul ol table figcaption dd dt'.split(
    ' ',
  ),
);
// Control and format characters (zero-width, direction overrides) and line separators.
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const MIN_REGION = 200;

type Region = 'main' | 'article';

/**
 * The page's text with a newline at every block end, scripts, styles, navigation and forms left
 * out, and where its `<main>` and `<article>` elements start and end in that text. An unclosed
 * comment or dropped element ends the page.
 */
function scan(html: string): { text: string; regions: Record<Region, [number, number][]> } {
  const parts: string[] = [];
  let len = 0;
  const push = (s: string) => {
    parts.push(s);
    len += s.length;
  };
  const regions: Record<Region, [number, number][]> = { main: [], article: [] };
  const depth = { main: 0, article: 0 };
  const start = { main: 0, article: 0 };
  let skip: string | null = null;
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    const end = lt < 0 ? html.length : lt;
    if (skip === null && end > i) push(html.slice(i, end));
    if (lt < 0) break;
    if (html.startsWith('<!--', lt)) {
      const close = html.indexOf('-->', lt + 4);
      if (close < 0) break;
      i = close + 3;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const gt = html.indexOf('>', lt);
      if (gt < 0) break;
      i = gt + 1;
      continue;
    }
    const t = tagName(html, lt);
    if (!t) {
      if (skip === null) push('<');
      i = lt + 1;
      continue;
    }
    const gt = html.indexOf('>', t.nameEnd);
    if (gt < 0) break;
    i = gt + 1;
    if (skip !== null) {
      if (t.closing && t.name === skip) skip = null;
      continue;
    }
    if (DROPPED.has(t.name)) {
      if (!t.closing && html[gt - 1] !== '/') skip = t.name;
      continue;
    }
    if (t.name === 'main' || t.name === 'article') {
      const r: Region = t.name;
      if (!t.closing) {
        if (depth[r]++ === 0) start[r] = len;
      } else if (depth[r] > 0 && --depth[r] === 0) {
        regions[r].push([start[r], len]);
      }
    }
    if (t.name === 'br' || (t.closing && BLOCKS.has(t.name))) push('\n');
  }
  return { text: parts.join(''), regions };
}

/**
 * The readable text of a page as paragraphs, in page order: the `<main>` or `<article>` part when
 * it has enough text, else the whole body; scripts, styles, navigation and forms are dropped.
 */
export function extractParagraphs(html: string): string[] {
  const { text, regions } = scan(html);
  let page = text;
  for (const r of ['main', 'article'] as const) {
    const region = regions[r].map(([a, b]) => text.slice(a, b)).join('\n');
    if (region.trim().length >= MIN_REGION) {
      page = region;
      break;
    }
  }
  return decodeEntities(page)
    .split('\n')
    .map((l) => l.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim())
    .filter((l) => l !== '');
}

/** A plain-text page as paragraphs split at blank lines. */
export function plainParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((l) => l.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim())
    .filter((l) => l !== '');
}
