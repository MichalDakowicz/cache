// No imports, so vitest can load this file as it is.

type About = { kind: 'note' | 'doc'; id: string } | { text: string } | null;
type Found = PromiseLike<{ data: unknown; error: { code?: string } | null }>;

/** True when the note or doc the question is "about" is kept out of AI; false for anything else. */
export async function aboutIsKeptOut(
  about: About,
  find: (table: 'notes' | 'docs', id: string) => Found,
  fail: (code: string | null) => Error,
): Promise<boolean> {
  if (!about || !('id' in about)) return false;
  const res = await find(about.kind === 'note' ? 'notes' : 'docs', about.id);
  if (res.error) throw fail(res.error.code ?? null);
  return !!res.data;
}
