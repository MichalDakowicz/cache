/**
 * Initial body of a new doc started from the capture bar:
 * `# <typed title>\n<typed body>`, or just `# ` when both are empty. The body only loses its blank
 * first and last lines: indentation and trailing hard-break spaces stay.
 */
export function newDocInitialBody(title: string, body: string): string {
  const t = title.trim();
  if (!t && !body.trim()) return '# ';
  const b = body.replace(/^(?:[ \t]*\n)+/, '').replace(/(?:\n[ \t]*)+$/, '');
  return b.trim() ? `# ${t}\n${b}` : `# ${t}\n`;
}
