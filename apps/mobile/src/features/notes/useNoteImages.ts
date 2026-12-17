import { useCallback, useReducer, useRef, useState } from 'react';
import { parseImageLine, type ImageToken } from '@cache/core';
import { composeBody, takeBody, type Outer } from './noteFrame';

/** The images of header or attachment lines. */
export const imageTokens = (lines: string[]): ImageToken[] =>
  lines.flatMap((l) => parseImageLine(l) ?? []);

/**
 * The parts of a note body: header and attachment lines are kept here and drawn outside the
 * editor, which only ever sees the text. `compose` and `take` deal in the whole body.
 */
export function useNoteImages(start: string) {
  const [first] = useState(() => takeBody(start));
  const outer = useRef<Outer>({ head: first.head, attach: first.attach });
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  const compose = useCallback(
    (title: string, text: string) => composeBody(outer.current, title, text),
    [],
  );
  /** Keeps the outer lines of a whole body and gives back its title and the editor's text. */
  const take = useCallback((body: string) => {
    const { head, attach, title, rest } = takeBody(body);
    outer.current = { head, attach };
    redraw();
    return { title, rest };
  }, []);

  return {
    head: imageTokens(outer.current.head),
    attach: imageTokens(outer.current.attach),
    compose,
    take,
  };
}
