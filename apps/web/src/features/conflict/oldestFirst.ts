/** Conflicts (anything with an ISO `at`) in the order they came up; ties keep their order. */
export const oldestFirst = <T extends { at: string }>(list: readonly T[]): T[] =>
  [...list].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
