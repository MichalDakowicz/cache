import { emitAppEvent, type AppEvent } from '../../lib/appEvents';
import type { Section } from '../../lib/route';
import { currentSection } from '../../lib/useRoute';

/**
 * Shows the notes section if needed (docs live there too), then tells the screen which
 * note or doc to open. Nothing happens beyond the navigation until a screen listens.
 */
export function openResult(kind: 'note' | 'doc', id: string, go: (section: Section) => void): void {
  const event: AppEvent = kind === 'note' ? { type: 'open-note', id } : { type: 'open-doc', id };
  if (currentSection() === 'notes') return emitAppEvent(event);
  go('notes');
  requestAnimationFrame(() => requestAnimationFrame(() => emitAppEvent(event)));
}
