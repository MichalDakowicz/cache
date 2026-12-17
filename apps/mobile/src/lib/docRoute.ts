import type { Origin, OpenDoc } from '../features/notes/noteNav';

/** What the doc screen is showing: stable for the whole life of one open doc, new or saved. */
export interface DocRoute {
  /** The new route's key, or the doc's id: never changes when a new doc gets its id. */
  routeKey: string | number;
  id: string | null;
  /** The new doc's first text. */
  initialBody: string;
  from: Origin | null;
  /** A new doc that has since been saved. */
  bound: boolean;
  /** A new route's capture draft token (`OpenDoc.token`): the draft this route takes over. */
  handoff?: string | undefined;
}

/**
 * Only a brand-new doc opens writing (caret on its first line, keyboard up). A new doc that was
 * saved keeps its number key, so opening it again later from the grid, search or a link must not.
 */
export const opensWriting = (route: DocRoute): boolean => route.id === null;

/** The route for what the nav store says is open; `bound` is the new doc this screen has just created. */
export function routeOf(open: OpenDoc, bound: { key: number; id: string } | null): DocRoute {
  if (open.kind === 'new') {
    return {
      routeKey: open.key,
      id: null,
      initialBody: open.initialBody,
      from: open.from,
      bound: false,
      handoff: open.token,
    };
  }
  if (bound && bound.id === open.id) {
    return { routeKey: bound.key, id: open.id, initialBody: '', from: open.from, bound: true };
  }
  return { routeKey: open.id, id: open.id, initialBody: '', from: open.from, bound: false };
}
