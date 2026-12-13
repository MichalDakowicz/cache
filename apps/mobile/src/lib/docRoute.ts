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
}

/** The route for what the nav store says is open; `bound` is the new doc this screen has just created. */
export function routeOf(open: OpenDoc, bound: { key: number; id: string } | null): DocRoute {
  if (open.kind === 'new') {
    return {
      routeKey: open.key,
      id: null,
      initialBody: open.initialBody,
      from: open.from,
      bound: false,
    };
  }
  if (bound && bound.id === open.id) {
    return { routeKey: bound.key, id: open.id, initialBody: '', from: open.from, bound: true };
  }
  return { routeKey: open.id, id: open.id, initialBody: '', from: open.from, bound: false };
}
