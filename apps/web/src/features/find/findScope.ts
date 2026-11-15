import { currentSection } from '../../lib/useRoute';
import type { Section } from '../../lib/route';
import { currentFinder, seedFromSelection, selectedIn, type OpenFinder } from './openFinder';

/** Ctrl F inside an open note or doc: what to search in, and the words to start with. */
export interface FindScope {
  finder: OpenFinder;
  seed: string;
}

/**
 * The scope for Ctrl F right now, or null when no note or doc is open. Notes and docs live in the
 * notes section: on any other screen a page that is still mounted does not count. Reads the selection.
 */
export function findScopeNow(section: () => Section = currentSection): FindScope | null {
  const finder = currentFinder();
  return finder && section() === 'notes'
    ? { finder, seed: seedFromSelection(selectedIn(finder)) }
    : null;
}
