import { addPicked } from '../images/addPicked';
import { whenOpen } from '../images/pickGuard';
import type { PickedImage } from '../images/types';
import { editBody } from '../notes/editBody';
import { textLine } from '../notes/noteFrame';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { sessionGuard } from '../sync/syncInstance';
import { insertPicked } from './docPickInsert';

/**
 * The lines of pictures stored for doc `id` go in once Cache is open, after text line `row` or at the
 * end. The change runs through the open editor's own save (or the saved row when it is closed), so
 * it is a normal edit that drafts and the conflict view already cover. Nothing goes in after a sign-out.
 */
export function commitDocLines(id: string, lines: string[], row: number | null): void {
  if (!lines.length) return;
  const live = sessionGuard();
  whenOpen(() => {
    if (!live()) return;
    void editBody(id, (body) => insertPicked(body, lines, row), 'docs').catch((e: unknown) =>
      toastSaveFailure(failKind(e)),
    );
  });
}

/** Pictures stored as images of doc `id`, their lines put in by `commitDocLines`. */
export const addToDoc = (picked: PickedImage[], id: string, row: number | null): void =>
  addPicked(picked, { kind: 'doc', id }, (ids) => commitDocLines(id, ids.map(textLine), row));
