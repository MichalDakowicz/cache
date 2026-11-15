/** The width of the search model's vectors; the server column is `vector(768)`. */
export const OWN_EMBED_DIMS = 768;

/** pgvector's text form from PostgREST, `[0.1,-0.2,...]`; an array is taken as it is. Null when it is not a vector. */
export function parseVector(value: unknown): Float32Array | null {
  let numbers: number[];
  if (Array.isArray(value)) numbers = value as number[];
  else if (typeof value === 'string') {
    const text = value.trim();
    if (!text.startsWith('[') || !text.endsWith(']')) return null;
    numbers = text.slice(1, -1).split(',').map(Number);
  } else return null;
  if (numbers.length !== OWN_EMBED_DIMS) return null;
  const out = new Float32Array(OWN_EMBED_DIMS);
  for (let i = 0; i < OWN_EMBED_DIMS; i++) {
    const n = numbers[i];
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    out[i] = n;
  }
  return out;
}

/** Unit length, so the cosine distance of two of them is `1 - dot`. A zero vector stays zero. */
export function normalise(v: Float32Array): Float32Array {
  let sum = 0;
  for (const n of v) sum += n * n;
  const norm = Math.sqrt(sum);
  if (!norm) return v;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = (v[i] ?? 0) / norm;
  return out;
}

/** The distance pgvector's `<=>` gives for two unit vectors. */
export function cosineDistance(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += (a[i] ?? 0) * (b[i] ?? 0);
  return 1 - dot;
}
