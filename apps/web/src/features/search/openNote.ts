import { emitAppEvent } from '../../lib/appEvents';
import type { Section } from '../../lib/route';
import { currentSection } from '../../lib/useRoute';

/** Shows the notes screen if needed, then tells it which note to open. */
export function openNote(id: string, go: (section: Section) => void): void {
  const event = { type: 'open-note', id } as const;
  if (currentSection() === 'notes') return emitAppEvent(event);
  go('notes');
  requestAnimationFrame(() => requestAnimationFrame(() => emitAppEvent(event)));
}
