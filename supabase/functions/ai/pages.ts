import { guardedGet } from '../_shared/guarded.ts';
import { decodeHtml, extractParagraphs, isHtmlType, plainParagraphs } from '../_shared/html.ts';
import { parseHttpUrl } from '../_shared/ssrf.ts';
import { cut } from './askText.ts';
import { readInOrder, selectText, type WebResult } from './webText.ts';

const PAGE_MS = 5000;
const PAGE_BYTES = 256 * 1024;
const MIN_TEXT = 200;
const SNIPPET_CHARS = 240;

/** A page that was read: the kept text goes to the model, the rest to the client. */
export type Page = { url: string; host: string; title: string; snippet: string; text: string };

const isPlain = (type: string): boolean => /^\s*text\/plain\b/i.test(type);

async function readPage(r: WebResult, q: string, signal: AbortSignal): Promise<Page | null> {
  const url = parseHttpUrl(r.url);
  if (!url) return null;
  const page = await guardedGet(url, {
    ms: PAGE_MS,
    maxBytes: PAGE_BYTES,
    userAgent: 'Cache research',
    accept: 'text/html, text/plain',
    wants: (t) => isHtmlType(t) || isPlain(t),
    signal,
  });
  if (!page || page.bytes.length === 0) return null;
  const decoded = decodeHtml(page.bytes, page.type);
  const text = selectText(isPlain(page.type) ? plainParagraphs(decoded) : extractParagraphs(decoded), q);
  if (text.length < MIN_TEXT) return null;
  const snippet = r.content || cut(text.replace(/\s+/g, ' ').trim(), SNIPPET_CHARS).trim();
  return { url: r.url, host: r.host, title: r.title || r.host, snippet, text };
}

/** The pages read (at most eight, failures replaced by later candidates) and how many were tried. */
export function readPages(
  picks: WebResult[],
  q: string,
  signal: AbortSignal,
  until: number,
): Promise<{ pages: Page[]; tried: number }> {
  return readInOrder(
    picks,
    (r) => readPage(r, q, signal),
    () => signal.aborted || Date.now() >= until,
  );
}
