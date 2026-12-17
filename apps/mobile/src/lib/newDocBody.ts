/**
 * Initial body of a new doc started from the capture bar:
 * `# <typed title>\n<typed body>`, or just `# ` when both are empty. The body only loses its blank
 * first and last lines (any whitespace, CRLF too): indentation and trailing hard-break spaces stay.
 */
export function newDocInitialBody(title: string, body: string): string {
  const t = title.trim();
  if (!t && !body.trim()) return '# ';
  const b = body.replace(/^(?:[^\S\n]*\n)+/, '').replace(/\r?(?:\n[^\S\n]*)+$/, '');
  return b.trim() ? `# ${t}\n${b}` : `# ${t}\n`;
}

/**
 * Nothing typed: only the empty heading a new doc starts with (`# `), or less. Anything else, even
 * a line of `#`, is the owner's text.
 */
export const isBlankNewDoc = (body: string): boolean => /^\s*#?\s*$/.test(body);
