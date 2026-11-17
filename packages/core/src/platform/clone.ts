/** `structuredClone` where it exists (not on Hermes); else a copy of the shapes the local store holds. */
export function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return clone(value) as T;
}

function clone(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof Date) return new Date(v.getTime());
  if (v instanceof ArrayBuffer) return v.slice(0);
  if (ArrayBuffer.isView(v)) {
    const view = v as unknown as Uint8Array;
    return view.slice();
  }
  if (Array.isArray(v)) return v.map(clone);
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [clone(k), clone(x)]));
  if (v instanceof Set) return new Set([...v].map(clone));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)]));
}
