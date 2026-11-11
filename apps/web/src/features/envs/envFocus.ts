/** Brings a key line into view and focuses its value button (the line itself when it has none). */
export function focusKeyLine(id: string): void {
  const line = document.querySelector<HTMLElement>(`.env-line[data-id="${CSS.escape(id)}"]`);
  if (!line) return;
  line.scrollIntoView({ block: 'nearest' });
  (line.querySelector<HTMLElement>('button.v') ?? line).focus();
}
