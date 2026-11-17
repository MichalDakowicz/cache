/** Undo must land after the move it undoes; a quick Undo would otherwise race it and lose. */
export function afterMove(move: Promise<unknown>, undo: () => Promise<unknown>): Promise<unknown> {
  return move.then(undo, undo);
}
