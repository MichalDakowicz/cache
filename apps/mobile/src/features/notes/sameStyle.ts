/** The grid hands every card a fresh style object: the numbers in it decide, not the object. */
export function sameStyle(a: object, b: object): boolean {
  const [x, y] = [a, b] as Record<string, unknown>[];
  const keys = new Set([...Object.keys(x ?? {}), ...Object.keys(y ?? {})]);
  return [...keys].every((k) => x?.[k] === y?.[k]);
}
