import { linkedFrom, type LinkTarget } from '@cache/core';

interface Titled {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
  trashedAt: string | null;
}

/** What a [[title]] opens: the newest live note of that name, else a doc; null when nothing matches. */
export function resolveWikiLink(
  title: string,
  from: string,
  notes: Titled[],
  docs: Titled[],
): LinkTarget | null {
  const live = (x: Titled) => !x.trashedAt;
  const [hit] = linkedFrom(
    { id: from, body: `[[${title}]]` },
    notes.filter(live),
    docs.filter(live),
  );
  return hit ?? null;
}
