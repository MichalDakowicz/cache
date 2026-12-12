/**
 * Initial body of a new doc started from the capture bar:
 * `# <typed title>\n<typed body>`, or just `# ` when both are empty.
 */
export function newDocInitialBody(title: string, body: string): string {
  const t = title.trim();
  const b = body.trim();
  if (!t && !b) return '# ';
  return b ? `# ${t}\n${body}` : `# ${t}\n`;
}
