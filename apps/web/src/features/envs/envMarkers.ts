import { checkAgainstExample, diffEnv, serializeDotenv, type DotenvLine } from '@cache/core';

/** `changed`: both files have the key with different values; `only`: this file has it, .env does not. */
export type Mark = 'changed' | 'only';

export interface Markers {
  marks: Map<string, Mark>;
  /** keys .env has and this file lacks */
  missing: string[];
  /** how many keys differ in any way */
  count: number;
}

/** What a marker dot says when pointed at, and what the greyed lines say. */
export const MARK_LABEL: Record<Mark, string> = {
  changed: 'Differs from .env',
  only: 'Not in .env',
};
export const MISSING_LABEL = 'Missing here';

export const EXAMPLE_NAME = '.env.example';
export const BASE_NAME = '.env';

/** How the open file differs from the project's .env. */
export function diffMarkers(file: DotenvLine[], base: DotenvLine[]): Markers {
  const d = diffEnv(base, file);
  const marks = new Map<string, Mark>();
  for (const key of d.added) marks.set(key, 'only');
  for (const { key } of d.changed) marks.set(key, 'changed');
  return { marks, missing: d.removed, count: d.added.length + d.removed.length + d.changed.length };
}

/** Keys the example has that the file lacks. */
export const exampleMissing = (file: DotenvLine[], example: DotenvLine[]): string[] =>
  checkAgainstExample(file, serializeDotenv(example)).missing;

/** The greyed `KEY=` lines to draw: both checks' missing keys, each once, in the order given. */
export function ghostKeys(...lists: string[][]): string[] {
  return [...new Set(lists.flat())];
}

/** `2 differ from .env`, `1 differs from .env`. */
export const differLabel = (count: number): string =>
  `${count} ${count === 1 ? 'differs' : 'differ'} from .env`;

interface Named {
  id: string;
  name: string;
}

/** The project's `.env` when the open file is another one; null otherwise. */
export function siblingBase<T extends Named>(files: T[], openId: string): T | null {
  return files.find((f) => f.name === BASE_NAME && f.id !== openId) ?? null;
}

export const exampleFile = <T extends Named>(files: T[], openId: string): T | null =>
  files.find((f) => f.name === EXAMPLE_NAME && f.id !== openId) ?? null;
