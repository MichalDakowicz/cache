import { createBases } from '@cache/core';

const bases = createBases();

/** Remembers which server version a note or doc was read from, so an editor can hand it back. */
export const rememberBase = bases.remember;

/** The base of a note or doc as it was read; none for one this page did not read from a row. */
export const baseOf = bases.baseOf;
