const RULE = /^[\s|:\-=*_]+$/;
const DASH_CELL = /^[-:\s]+$/;

function plainLine(line: string): string {
  if (RULE.test(line)) return '';
  let text = line.trim();
  if (text.includes('|')) {
    // a table row: its cells, without separator cells made only of dashes and colons
    text = text
      .split('|')
      .map((c) => c.trim())
      .filter((c) => c && !DASH_CELL.test(c))
      .join(' · ');
  }
  return text
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s?/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '$1')
    .replace(/(^|\W)__(?=\S)(.+?)(?<=\S)__(?!\w)/g, '$1$2')
    .replace(/`+/g, '')
    .replace(/\s*·?\s*-{3,}[-\s·:|]*/g, ' ')
    .replace(/(^|\s)[=_]{3,}(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A found piece as plain text: markdown syntax such as table pipes, hashes and emphasis is dropped. */
export function plainSnippet(snippet: string): string {
  return snippet.split(/\r?\n/).map(plainLine).filter(Boolean).join(' ').trim();
}

/** The quiet line under a result: "…text…". The server marks where it cut; no second "…" there. */
export function snippetLine(snippet: string): string {
  const text = plainSnippet(snippet);
  return `…${text}${text.endsWith('…') ? '' : '…'}`;
}
